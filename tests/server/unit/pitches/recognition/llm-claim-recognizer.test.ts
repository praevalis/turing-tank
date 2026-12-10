import { describe, expect, it, vi } from 'vitest';

import { LlmClaimRecognizer } from '@/server/pitches/recognition/llm-claim-recognizer';
import type { ModelGateway } from '@/server/platform/llm';

describe('LLM claim recognizer', () => {
    it('requests grounded structured claims and removes duplicate assertions', async () => {
        const gateway = createGateway({
            claims: [
                { claimKind: 'customer', claimText: ' Clinics reduce missed appointments. ' },
                { claimKind: 'customer', claimText: 'clinics reduce missed appointments.' },
                { claimKind: 'traction', claimText: 'Retention is 92%.' },
            ],
        });
        const service = new LlmClaimRecognizer(gateway);

        await expect(service.recognize('Founder source text')).resolves.toEqual([
            { claimKind: 'customer', claimText: 'Clinics reduce missed appointments.' },
            { claimKind: 'traction', claimText: 'Retention is 92%.' },
        ]);

        const request = vi.mocked(gateway.invoke).mock.calls[0]?.[0];
        expect(request?.messages[0]?.content).toContain('meaningful assertions');
        expect(request?.messages[1]?.content).toContain('Founder source text');
        expect(request?.output.name).toBe('recognized_pitch_claims');
    });

    it('returns an empty result when no claims are recognized', async () => {
        const service = new LlmClaimRecognizer(createGateway({ claims: [] }));

        await expect(service.recognize('Ambiguous source')).resolves.toEqual([]);
    });
});

function createGateway(value: unknown): ModelGateway {
    return {
        invoke: vi.fn(async (request) => ({
            attempts: [],
            clientId: 'test-client',
            model: 'test-model',
            provider: 'test',
            usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
            value: request.output.parse(value),
        })),
        invokeToolStep: vi.fn(async () => {
            throw new Error('Tool calling is not used by claim recognition.');
        }),
    };
}
