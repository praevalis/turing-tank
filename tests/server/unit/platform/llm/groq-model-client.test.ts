import { describe, expect, it, vi } from 'vitest';

import { GroqModelClient } from '@/server/platform/llm/adapters/groq-model-client';
import { ModelAttemptError } from '@/server/platform/llm/errors';
import { modelRequest } from '@tests/fixtures/llm';

const model = 'openai/gpt-oss-20b';
const expectedUsage = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };

/** Builds wire responses owned by the Groq adapter tests. */
function createGroqResponse(
    content: string | null = '{"answer":"A typed result"}',
    finishReason = 'stop',
    refusal: string | null = null,
) {
    return {
        model,
        choices: [{ finish_reason: finishReason, message: { content, refusal } }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    };
}

describe('Groq model client', () => {
    it('maps native tool calls into the provider-neutral contract', async () => {
        const fetcher = vi.fn<typeof fetch>(async () =>
            Response.json({
                model,
                choices: [
                    {
                        finish_reason: 'tool_calls',
                        message: {
                            content: null,
                            refusal: null,
                            tool_calls: [
                                {
                                    id: 'call-1',
                                    type: 'function',
                                    function: {
                                        name: 'lookup_claim',
                                        arguments: '{"claimId":"claim-1"}',
                                    },
                                },
                            ],
                        },
                    },
                ],
                usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
            }),
        );
        const request = {
            ...modelRequest,
            tools: [
                {
                    description: 'Looks up a claim.',
                    input: modelRequest.output,
                    name: 'lookup_claim',
                },
            ],
        };

        const result = await new GroqModelClient(
            'groq-test',
            model,
            'private-key',
            fetcher,
        ).generateToolStep(request, new AbortController().signal);

        expect(result).toEqual({
            model,
            toolCalls: [{ id: 'call-1', name: 'lookup_claim', arguments: { claimId: 'claim-1' } }],
            usage: expectedUsage,
            value: undefined,
        });

        const body: unknown = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
        expect(body).toMatchObject({
            model,
            tools: [
                {
                    type: 'function',
                    function: {
                        name: 'lookup_claim',
                        description: 'Looks up a claim.',
                        parameters: modelRequest.output.jsonSchema,
                    },
                },
            ],
            tool_choice: 'auto',
        });
    });

    it('sends a configured model ID without an application allowlist', async () => {
        const configuredModel = 'provider/new-model';
        const fetcher = vi.fn<typeof fetch>(async () =>
            Response.json({
                ...createGroqResponse(),
                model: configuredModel,
            }),
        );
        const result = await new GroqModelClient(
            'groq-test',
            configuredModel,
            'key',
            fetcher,
        ).generate(modelRequest, new AbortController().signal);

        expect(result.model).toBe(configuredModel);
        const body: unknown = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
        expect(body).toMatchObject({ model: configuredModel });
    });

    it.each(['-1', 'not-a-delay', ''])(
        'ignores invalid Retry-After values: %s',
        async (retryAfter) => {
            const fetcher = vi.fn<typeof fetch>(
                async () =>
                    new Response(null, {
                        status: 429,
                        headers: { 'retry-after': retryAfter },
                    }),
            );
            await expect(
                new GroqModelClient('groq-test', model, 'key', fetcher).generate(
                    modelRequest,
                    new AbortController().signal,
                ),
            ).rejects.toMatchObject({ reason: 'rate_limited', retryAfterMs: undefined });
        },
    );

    it('normalizes cancellation without exposing transport exceptions', async () => {
        const controller = new AbortController();
        const fetcher = vi.fn<typeof fetch>(async () => {
            controller.abort();
            throw new Error('Private cancellation details');
        });
        await expect(
            new GroqModelClient('groq-test', model, 'key', fetcher).generate(
                modelRequest,
                controller.signal,
            ),
        ).rejects.toEqual(new ModelAttemptError('timeout'));
    });

    it('translates structured requests and returns usage without exposing Groq envelopes', async () => {
        const fetcher = vi.fn<typeof fetch>(async () => Response.json(createGroqResponse()));
        const signal = new AbortController().signal;
        const result = await new GroqModelClient(
            'groq-test',
            model,
            'private-key',
            fetcher,
        ).generate(modelRequest, signal);

        expect(result).toEqual({
            value: { answer: 'A typed result' },
            model,
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        });
        const call = fetcher.mock.calls[0];
        expect(call?.[0]).toBe('https://api.groq.com/openai/v1/chat/completions');
        expect(call?.[1]).toMatchObject({
            signal,
            method: 'POST',
            headers: { Authorization: 'Bearer private-key' },
        });
        const body: unknown = JSON.parse(String(call?.[1]?.body));
        expect(body).toMatchObject({
            model,
            messages: modelRequest.messages,
            max_completion_tokens: 100,
            stream: false,
            response_format: {
                type: 'json_schema',
                json_schema: {
                    name: 'example',
                    strict: true,
                    schema: modelRequest.output.jsonSchema,
                },
            },
        });
    });

    it.each([
        [429, 'rate_limited'],
        [503, 'unavailable'],
        [408, 'unavailable'],
        [401, 'rejected'],
    ])('normalizes status %i without consuming private error bodies', async (status, reason) => {
        const response = new Response('private prompt and credentials', {
            status,
            headers: { 'retry-after': '2' },
        });
        const read = vi.spyOn(response, 'json');
        const fetcher = vi.fn<typeof fetch>(async () => response);

        await expect(
            new GroqModelClient('groq-test', model, 'private-key', fetcher).generate(
                modelRequest,
                new AbortController().signal,
            ),
        ).rejects.toMatchObject({ reason, ...(status === 429 ? { retryAfterMs: 2_000 } : {}) });
        expect(read).not.toHaveBeenCalled();
        expect(fetcher).toHaveBeenCalledTimes(1);
    });

    it.each([
        { body: 'bad-json', reason: 'invalid_response', usage: undefined },
        { body: createGroqResponse('not JSON'), reason: 'invalid_response', usage: expectedUsage },
        {
            body: createGroqResponse('{"answer":"truncated"}', 'length'),
            reason: 'invalid_response',
            usage: expectedUsage,
        },
        { body: createGroqResponse(null), reason: 'invalid_response', usage: expectedUsage },
        {
            body: createGroqResponse(null, 'stop', 'Private refusal'),
            reason: 'rejected',
            usage: expectedUsage,
        },
        {
            body: createGroqResponse(null, 'content_filter'),
            reason: 'rejected',
            usage: expectedUsage,
        },
        {
            body: { ...createGroqResponse(), model: 'unexpected-model' },
            reason: 'invalid_response',
            usage: expectedUsage,
        },
        {
            body: { ...createGroqResponse(), usage: null },
            reason: 'invalid_response',
            usage: undefined,
        },
    ])(
        'retains valid usage when rejecting provider output: %#',
        async ({ body, reason, usage }) => {
            const fetcher = vi.fn<typeof fetch>(async () =>
                typeof body === 'string' ? new Response(body) : Response.json(body),
            );

            await expect(
                new GroqModelClient('groq-test', model, 'private-key', fetcher).generate(
                    modelRequest,
                    new AbortController().signal,
                ),
            ).rejects.toMatchObject({ reason, usage });
        },
    );

    it('preserves a rate limit when discarding its response body fails', async () => {
        const body = new ReadableStream<Uint8Array>({
            cancel: () => {
                throw new Error('Private cleanup details');
            },
        });
        const response = new Response(body, { status: 429, headers: { 'retry-after': '2' } });
        const fetcher = vi.fn<typeof fetch>(async () => response);
        const client = new GroqModelClient('groq-test', model, 'key', fetcher);

        await expect(
            client.generate(modelRequest, new AbortController().signal),
        ).rejects.toMatchObject({
            reason: 'rate_limited',
            retryAfterMs: 2_000,
            responseCleanupFailed: true,
        });
    });

    it('normalizes a failed response-body read without retaining private exceptions', async () => {
        const body = new ReadableStream<Uint8Array>({
            start: (controller) => {
                controller.error(new Error('Private response-body failure'));
            },
        });
        const fetcher = vi.fn<typeof fetch>(async () => new Response(body));
        const client = new GroqModelClient('groq-test', model, 'key', fetcher);

        await expect(client.generate(modelRequest, new AbortController().signal)).rejects.toEqual(
            new ModelAttemptError('unavailable'),
        );
    });

    it('normalizes transport failures without carrying unsafe causes', async () => {
        const fetcher = vi.fn<typeof fetch>(async () => {
            throw new Error('private-key and prompt');
        });
        await expect(
            new GroqModelClient('groq-test', model, 'private-key', fetcher).generate(
                modelRequest,
                new AbortController().signal,
            ),
        ).rejects.toEqual(new ModelAttemptError('unavailable'));
    });

    it('supports HTTP-date Retry-After headers', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-02T00:00:00Z'));
        try {
            const fetcher = vi.fn<typeof fetch>(
                async () =>
                    new Response(null, {
                        status: 429,
                        headers: { 'retry-after': 'Wed, 02 Dec 2026 00:00:05 GMT' },
                    }),
            );
            await expect(
                new GroqModelClient('groq-test', model, 'key', fetcher).generate(
                    modelRequest,
                    new AbortController().signal,
                ),
            ).rejects.toMatchObject({ reason: 'rate_limited', retryAfterMs: 5_000 });
        } finally {
            vi.useRealTimers();
        }
    });
});
