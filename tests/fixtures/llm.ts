import { vi } from 'vitest';

import type { ModelClient } from '@/server/platform/llm/ports/model-client';
import type {
    ModelGatewayOptions,
    ModelRequest,
    ModelResponse,
    ModelToolResponse,
    StructuredModelRequest,
} from '@/server/platform/llm/types';

export const modelAnswer = { answer: 'A typed result' };

export const modelRequest: ModelRequest = {
    messages: [{ role: 'user', content: 'Private founder material' }],
    maxOutputTokens: 100,
    output: {
        name: 'example',
        jsonSchema: {
            type: 'object',
            properties: { answer: { type: 'string' } },
            required: ['answer'],
            additionalProperties: false,
        },
    },
};

export const modelInvocation: StructuredModelRequest<typeof modelAnswer> = {
    ...modelRequest,
    output: {
        ...modelRequest.output,
        parse: (value) => {
            if (
                typeof value !== 'object' ||
                value === null ||
                !('answer' in value) ||
                typeof value.answer !== 'string'
            ) {
                throw new Error('Invalid fixture answer');
            }

            return { answer: value.answer.trim() };
        },
    },
};

export const gatewayOptions: ModelGatewayOptions = {
    maxAttempts: 3,
    attemptTimeoutMs: 100,
    totalTimeoutMs: 250,
    rateLimitCooldownMs: 1_000,
};

export const modelResponse: ModelResponse = {
    value: { answer: ' A typed result ' },
    model: 'example-model',
    usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
};

/** Creates a configured client double without mocking gateway implementation details. */
export function createModelClient(id: string, provider = 'example', model = 'example-model') {
    return {
        id,
        provider,
        model,
        capabilities: vi.fn<ModelClient['capabilities']>(() => ({
            structuredOutput: true,
            streaming: false,
            toolCalling: false,
        })),
        generate: vi.fn<ModelClient['generate']>(async () => ({ ...modelResponse, model })),
        generateToolStep: vi.fn<ModelClient['generateToolStep']>(
            async () =>
                ({
                    model,
                    toolCalls: [],
                    usage: modelResponse.usage,
                    value: modelResponse.value,
                }) satisfies ModelToolResponse,
        ),
    };
}

/** Creates the safe operational logger injected into model execution. */
export function createModelLogger() {
    return { info: vi.fn(), warn: vi.fn() };
}
