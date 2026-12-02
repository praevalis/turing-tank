import { z } from 'zod';

import { ModelAttemptError } from '../errors';
import type { ModelClient } from '../ports/model-client';
import type {
    ModelCapabilities,
    ModelFailureReason,
    ModelRequest,
    ModelResponse,
    ModelUsage,
} from '../types';

const groqUsageReadSchema = z.object({
    prompt_tokens: z.number().int().nonnegative(),
    completion_tokens: z.number().int().nonnegative(),
    total_tokens: z.number().int().nonnegative(),
});

const groqResponseReadSchema = z.object({
    model: z.string().min(1),
    choices: z
        .array(
            z.object({
                finish_reason: z.string(),
                message: z.object({
                    content: z.string().nullable(),
                    refusal: z.string().nullish(),
                }),
            }),
        )
        .length(1),
});

/** Adapts one configured Groq client to the provider-neutral model request contract. */
export class GroqModelClient implements ModelClient {
    public readonly provider = 'groq';

    public constructor(
        public readonly id: string,
        public readonly model: string,
        private readonly apiKey: string,
        private readonly fetcher: typeof fetch = fetch,
    ) {}

    /**
     * Reports implemented adapter operations; Groq validates model compatibility.
     *
     * @returns The operations implemented by this adapter.
     */
    public capabilities(): ModelCapabilities {
        // TODO: Implement streaming and tool-calling contracts before enabling these flags.
        // Groq supports both; false reflects the adapter's current implementation.
        return { structuredOutput: true, streaming: false, toolCalling: false };
    }

    /**
     * Generates one response without retries or caller-specific output validation.
     *
     * @param request Provider-neutral messages and output definition.
     * @param signal Cancellation covering transport and response-body consumption.
     * @returns Parsed output and validated attribution and usage.
     * @throws {ModelAttemptError} On a normalized transport or provider-response failure.
     */
    public async generate(request: ModelRequest, signal: AbortSignal): Promise<ModelResponse> {
        const body = JSON.stringify({
            model: this.model,
            messages: request.messages,
            max_completion_tokens: request.maxOutputTokens,
            stream: false,
            response_format: {
                type: 'json_schema',
                json_schema: {
                    name: request.output.name,
                    strict: true,
                    schema: request.output.jsonSchema,
                },
            },
        });
        let response: Response;

        // Only transport errors are translated here; request-construction faults remain internal.
        try {
            response = await this.fetcher('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json',
                },
                body,
                signal,
            });
        } catch {
            throw new ModelAttemptError(signal.aborted ? 'timeout' : 'unavailable');
        }

        if (!response.ok) {
            await this.rejectResponse(response);
        }

        return this.readResponse(response, signal);
    }

    /** Preserves HTTP classification even when discarding its unread error body fails. */
    private async rejectResponse(response: Response): Promise<never> {
        let reason: ModelFailureReason = 'rejected';
        let retryAfterMs: number | undefined;

        if (response.status === 429) {
            reason = 'rate_limited';
            retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
        } else if (response.status === 408 || response.status >= 500) {
            reason = 'unavailable';
        }

        let responseCleanupFailed = false;

        try {
            // Error bodies can contain submitted prompts; never inspect them for diagnostics.
            await response.body?.cancel();
        } catch {
            responseCleanupFailed = true;
        }

        throw new ModelAttemptError(reason, {
            retryAfterMs,
            ...(responseCleanupFailed ? { responseCleanupFailed: true } : {}),
        });
    }

    /** Retains independently valid usage even if the remaining response cannot be accepted. */
    private async readResponse(response: Response, signal: AbortSignal): Promise<ModelResponse> {
        const body = await this.readJsonBody(response, signal);
        let usage: ModelUsage | undefined;

        if (typeof body === 'object' && body !== null && 'usage' in body) {
            const parsedUsage = groqUsageReadSchema.safeParse(body.usage);

            if (parsedUsage.success) {
                usage = {
                    inputTokens: parsedUsage.data.prompt_tokens,
                    outputTokens: parsedUsage.data.completion_tokens,
                    totalTokens: parsedUsage.data.total_tokens,
                };
            }
        }

        const parsedResponse = groqResponseReadSchema.safeParse(body);

        if (!parsedResponse.success || usage === undefined) {
            throw new ModelAttemptError('invalid_response', { usage });
        }

        const [choice] = parsedResponse.data.choices;

        if (parsedResponse.data.model !== this.model || choice === undefined) {
            throw new ModelAttemptError('invalid_response', { usage });
        }

        if (choice.message.refusal || choice.finish_reason === 'content_filter') {
            throw new ModelAttemptError('rejected', { usage });
        }

        if (choice.finish_reason !== 'stop' || choice.message.content === null) {
            throw new ModelAttemptError('invalid_response', { usage });
        }

        let value: unknown;

        try {
            value = JSON.parse(choice.message.content);
        } catch {
            throw new ModelAttemptError('invalid_response', { usage });
        }

        return { value, model: parsedResponse.data.model, usage };
    }

    /** Sanitizes only response-body I/O and JSON errors, which may contain private output. */
    private async readJsonBody(response: Response, signal: AbortSignal): Promise<unknown> {
        try {
            return await response.json();
        } catch (error: unknown) {
            if (signal.aborted) {
                throw new ModelAttemptError('timeout');
            }

            if (error instanceof SyntaxError) {
                throw new ModelAttemptError('invalid_response');
            }

            throw new ModelAttemptError('unavailable');
        }
    }
}

/** Accepts Retry-After seconds or HTTP dates; invalid headers use the gateway's default cooldown. */
function parseRetryAfter(value: string | null): number | undefined {
    if (value === null || value.trim() === '') {
        return undefined;
    }

    const seconds = Number(value);

    if (!Number.isNaN(seconds)) {
        if (!Number.isFinite(seconds) || seconds < 0) {
            return undefined;
        }

        const delayMs = seconds * 1_000;

        return Number.isFinite(delayMs) ? delayMs : undefined;
    }

    const timestamp = Date.parse(value);

    if (!Number.isFinite(timestamp)) {
        return undefined;
    }

    return Math.max(0, timestamp - Date.now());
}
