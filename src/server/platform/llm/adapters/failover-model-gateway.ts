import type { Logger } from '@/server/platform/logging';
import type { LogFields } from '@/server/platform/logging/types';
import { getRequestContext } from '@/server/platform/request-context';

import { ModelAttemptError, ModelInternalFailureError, ModelUnavailableError } from '../errors';
import type { ModelClient } from '../ports/model-client';
import type { ModelGateway } from '../ports/model-gateway';
import type {
    ModelAttempt,
    ModelAttemptOutcome,
    ModelGatewayOptions,
    ModelResponse,
    ModelResult,
    ModelToolResponse,
    ModelToolResult,
    ModelUsage,
    StructuredModelRequest,
    StructuredToolCallingModelRequest,
} from '../types';

interface ValidatedResponse<Value> {
    response: ModelResponse;
    value: Value;
}

interface ValidatedToolResponse<Value> {
    response: ModelToolResponse;
    value: Value | undefined;
}

/** Coordinates configured clients with output validation, execution limits, and failover. */
export class FailoverModelGateway implements ModelGateway {
    private readonly cooldowns = new Map<string, number>();

    public constructor(
        private readonly clients: ReadonlyArray<ModelClient>,
        private readonly options: ModelGatewayOptions,
        private readonly logger: Pick<Logger, 'info' | 'warn'>,
    ) {}

    /**
     * Invokes available clients in order and records each attempt once.
     *
     * @param request Messages, token budget, and the caller's output contract.
     * @returns Validated output, usage, and attribution for every attempted call.
     * @throws {ModelUnavailableError} When no compatible, available client succeeds.
     * @throws {ModelInternalFailureError} When a client fails outside its expected error contract.
     */
    public async invoke<Value>(
        request: StructuredModelRequest<Value>,
    ): Promise<ModelResult<Value>> {
        const invocationDeadline = performance.now() + this.options.totalTimeoutMs;
        const attempts: ModelAttempt[] = [];

        for (const client of this.clients) {
            const startedAt = performance.now();

            if (startedAt >= invocationDeadline || attempts.length >= this.options.maxAttempts) {
                break;
            }

            if (
                !client.capabilities().structuredOutput ||
                (this.cooldowns.get(client.id) ?? 0) > Date.now()
            ) {
                continue;
            }

            const attemptDeadline = Math.min(
                invocationDeadline,
                startedAt + this.options.attemptTimeoutMs,
            );
            let result: ValidatedResponse<Value> | undefined;
            let failure: ModelAttemptError | undefined;
            let outcome: ModelAttemptOutcome = 'internal_failure';

            try {
                result = await this.runAttempt(client, request, attemptDeadline);
                outcome = 'success';
            } catch (error: unknown) {
                if (error instanceof ModelAttemptError) {
                    failure = error;
                    outcome = error.reason;
                }
            }

            const usage = result?.response.usage ?? failure?.usage;
            const attempt: ModelAttempt = {
                clientId: client.id,
                provider: client.provider,
                model: result?.response.model ?? client.model,
                durationMs: performance.now() - startedAt,
                outcome,
                ...(usage === undefined ? {} : { usage }),
                ...(failure?.responseCleanupFailed ? { responseCleanupFailed: true } : {}),
            };

            attempts.push(attempt);
            this.logAttempt(attempt);

            if (outcome === 'internal_failure') {
                throw new ModelInternalFailureError(attempts);
            }

            if (result !== undefined) {
                return {
                    value: result.value,
                    provider: client.provider,
                    model: result.response.model,
                    clientId: client.id,
                    usage: result.response.usage,
                    attempts,
                };
            }

            if (failure?.reason === 'rate_limited') {
                this.coolDown(client.id, failure.retryAfterMs);
            }

            // Authentication failures and safety refusals remain non-retryable.
            if (failure?.reason === 'rejected') {
                break;
            }
        }

        throw new ModelUnavailableError(attempts);
    }

    /**
     * Invokes one provider-native tool step with the same failover and deadline policy as normal
     * structured generation. Tool execution and subsequent model steps belong to the LangGraph
     * investor subgraph, which keeps this gateway focused on provider access.
     *
     * @param request Messages, tools, token budget, and final output contract.
     * @returns Validated final output or neutral tool calls with safe attribution.
     * @throws {ModelUnavailableError} When no compatible client completes the step.
     * @throws {ModelInternalFailureError} When a client violates its expected error contract.
     */
    public async invokeToolStep<Value>(
        request: StructuredToolCallingModelRequest<Value>,
    ): Promise<ModelToolResult<Value>> {
        const invocationDeadline = performance.now() + this.options.totalTimeoutMs;
        const attempts: ModelAttempt[] = [];

        for (const client of this.clients) {
            const startedAt = performance.now();

            if (startedAt >= invocationDeadline || attempts.length >= this.options.maxAttempts) {
                break;
            }

            if (
                !client.capabilities().toolCalling ||
                (this.cooldowns.get(client.id) ?? 0) > Date.now()
            ) {
                continue;
            }

            const attemptDeadline = Math.min(
                invocationDeadline,
                startedAt + this.options.attemptTimeoutMs,
            );
            let result: ValidatedToolResponse<Value> | undefined;
            let failure: ModelAttemptError | undefined;
            let outcome: ModelAttemptOutcome = 'internal_failure';

            try {
                result = await this.runToolAttempt(client, request, attemptDeadline);
                outcome = 'success';
            } catch (error: unknown) {
                if (error instanceof ModelAttemptError) {
                    failure = error;
                    outcome = error.reason;
                }
            }

            const usage = result?.response.usage ?? failure?.usage;
            const attempt: ModelAttempt = {
                clientId: client.id,
                provider: client.provider,
                model: result?.response.model ?? client.model,
                durationMs: performance.now() - startedAt,
                outcome,
                ...(usage === undefined ? {} : { usage }),
                ...(failure?.responseCleanupFailed ? { responseCleanupFailed: true } : {}),
            };

            attempts.push(attempt);
            this.logAttempt(attempt);

            if (outcome === 'internal_failure') {
                throw new ModelInternalFailureError(attempts);
            }

            if (result !== undefined) {
                return {
                    value: result.value,
                    toolCalls: result.response.toolCalls,
                    provider: client.provider,
                    model: result.response.model,
                    clientId: client.id,
                    usage: result.response.usage,
                    attempts,
                };
            }

            if (failure?.reason === 'rate_limited') {
                this.coolDown(client.id, failure.retryAfterMs);
            }

            if (failure?.reason === 'rejected') {
                break;
            }
        }

        throw new ModelUnavailableError(attempts);
    }

    /** Bounds client execution and output validation under one cancellable attempt deadline. */
    private async runAttempt<Value>(
        client: ModelClient,
        request: StructuredModelRequest<Value>,
        deadline: number,
    ): Promise<ValidatedResponse<Value>> {
        const controller = new AbortController();
        let response: ModelResponse | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;

        this.assertBeforeDeadline(deadline);

        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
                () => {
                    reject(new ModelAttemptError('timeout', { usage: response?.usage }));
                    controller.abort();
                },
                Math.max(0, deadline - performance.now()),
            );
        });

        const generateAndValidate = async (): Promise<ValidatedResponse<Value>> => {
            response = await client.generate(
                {
                    messages: request.messages,
                    maxOutputTokens: request.maxOutputTokens,
                    output: { name: request.output.name, jsonSchema: request.output.jsonSchema },
                },
                controller.signal,
            );
            this.assertBeforeDeadline(deadline, response.usage);

            let value: Value;

            try {
                value = request.output.parse(response.value);
            } catch {
                this.assertBeforeDeadline(deadline, response.usage);
                throw new ModelAttemptError('invalid_response', { usage: response.usage });
            }

            // Synchronous validation can delay timer callbacks; reject late results explicitly.
            this.assertBeforeDeadline(deadline, response.usage);

            return { response, value };
        };

        try {
            return await Promise.race([generateAndValidate(), timeout]);
        } finally {
            clearTimeout(timer);
        }
    }

    /** Bounds one provider-native tool step and validates only final structured output. */
    private async runToolAttempt<Value>(
        client: ModelClient,
        request: StructuredToolCallingModelRequest<Value>,
        deadline: number,
    ): Promise<ValidatedToolResponse<Value>> {
        const controller = new AbortController();
        let response: ModelToolResponse | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;

        this.assertBeforeDeadline(deadline);

        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
                () => {
                    reject(new ModelAttemptError('timeout', { usage: response?.usage }));
                    controller.abort();
                },
                Math.max(0, deadline - performance.now()),
            );
        });

        const generateAndValidate = async (): Promise<ValidatedToolResponse<Value>> => {
            response = await client.generateToolStep(
                {
                    messages: request.messages,
                    maxOutputTokens: request.maxOutputTokens,
                    output: { name: request.output.name, jsonSchema: request.output.jsonSchema },
                    tools: request.tools,
                },
                controller.signal,
            );
            this.assertBeforeDeadline(deadline, response.usage);

            if (response.toolCalls.length > 0) {
                return { response, value: undefined };
            }

            if (response.value === undefined) {
                throw new ModelAttemptError('invalid_response', { usage: response.usage });
            }

            let value: Value;

            try {
                value = request.output.parse(response.value);
            } catch {
                this.assertBeforeDeadline(deadline, response.usage);
                throw new ModelAttemptError('invalid_response', { usage: response.usage });
            }

            this.assertBeforeDeadline(deadline, response.usage);
            return { response, value };
        };

        try {
            return await Promise.race([generateAndValidate(), timeout]);
        } finally {
            clearTimeout(timer);
        }
    }

    /** Uses monotonic elapsed time so wall-clock adjustments cannot extend an invocation. */
    private assertBeforeDeadline(deadline: number, usage?: ModelUsage): void {
        if (performance.now() >= deadline) {
            throw new ModelAttemptError('timeout', { usage });
        }
    }

    /** Extends a client's wall-clock cooldown using its retry hint or the configured delay. */
    private coolDown(clientId: string, retryAfterMs: number | undefined): void {
        const delayMs = retryAfterMs ?? this.options.rateLimitCooldownMs;
        const currentDeadline = this.cooldowns.get(clientId) ?? 0;

        this.cooldowns.set(clientId, Math.max(currentDeadline, Date.now() + delayMs));
    }

    /** Logs safe operational fields without passing provider exceptions or request data. */
    private logAttempt(attempt: ModelAttempt): void {
        const fields: LogFields = {
            client_id: attempt.clientId,
            provider: attempt.provider,
            model: attempt.model,
            duration_ms: attempt.durationMs,
            outcome: attempt.outcome,
            response_cleanup_failed: attempt.responseCleanupFailed,
            request_id: getRequestContext()?.requestId,
        };

        if (attempt.outcome === 'success') {
            this.logger.info('model_attempt_completed', 'Model generation completed.', fields);
        } else {
            this.logger.warn('model_attempt_failed', 'Model generation attempt failed.', fields);
        }
    }
}
