import { afterEach, describe, expect, it, vi } from 'vitest';

import { BoundedResearchGateway } from '@/server/evidence/research/adapters/bounded-research-gateway';
import { TavilyResearchProvider } from '@/server/evidence/research/adapters/tavily-research-provider';
import {
    ResearchAttemptError,
    ResearchInternalFailureError,
    ResearchUnavailableError,
} from '@/server/evidence/research/errors';
import type { ResearchProvider } from '@/server/evidence/research/ports/research-provider';
import type {
    ResearchCandidate,
    ResearchGatewayOptions,
    ResearchScope,
} from '@/server/evidence/research/types';

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('bounded research gateway', () => {
    it('passes only the confirmed claim and bounded scope to the provider', async () => {
        const provider = createResearchProvider();
        const gateway = new BoundedResearchGateway([provider], gatewayOptions, createLogger());

        const result = await gateway.research({
            claimId: 'claim-1',
            claimText: '  Clinics reduce missed appointments with the product.  ',
            scope: researchScope,
        });

        expect(result).toMatchObject({
            provider: 'example',
            providerId: 'example-primary',
            candidates: [candidate],
            attempts: [{ outcome: 'success', resultCount: 1 }],
        });
        expect(provider.lookup).toHaveBeenCalledWith(
            {
                excludeDomains: [],
                includeDomains: ['example.com'],
                maxContentCharacters: 1_000,
                maxResults: 3,
                query: 'Clinics reduce missed appointments with the product.',
            },
            expect.any(AbortSignal),
        );
        expect(JSON.stringify(provider.lookup.mock.calls)).not.toContain('claim-1');
    });

    it('rejects claims or scopes that exceed the configured boundary', async () => {
        const provider = createResearchProvider();
        const gateway = new BoundedResearchGateway([provider], gatewayOptions, createLogger());

        await expect(
            gateway.research({
                claimId: 'claim-1',
                claimText: 'x'.repeat(gatewayOptions.maxClaimCharacters + 1),
                scope: researchScope,
            }),
        ).rejects.toMatchObject({ code: 'research_request_invalid' });

        expect(provider.lookup).not.toHaveBeenCalled();
    });

    it('fails over to the next configured provider after a transient failure', async () => {
        const provider = createResearchProvider('primary');
        const backup = createResearchProvider('backup', 'backup-provider');
        provider.lookup.mockRejectedValueOnce(new ResearchAttemptError('unavailable'));
        const gateway = new BoundedResearchGateway(
            [provider, backup],
            gatewayOptions,
            createLogger(),
        );

        const result = await gateway.research({
            claimId: 'claim-1',
            claimText: 'Clinics reduce missed appointments with the product.',
            scope: researchScope,
        });

        expect(result.attempts.map(({ outcome }) => outcome)).toEqual(['unavailable', 'success']);
        expect(provider.lookup).toHaveBeenCalledTimes(1);
        expect(backup.lookup).toHaveBeenCalledTimes(1);
    });

    it('does not retry a provider rejection', async () => {
        const provider = createResearchProvider();
        provider.lookup.mockRejectedValue(new ResearchAttemptError('rejected'));
        const gateway = new BoundedResearchGateway([provider], gatewayOptions, createLogger());

        await expect(
            gateway.research({ claimId: 'claim-1', claimText: 'A claim.', scope: researchScope }),
        ).rejects.toBeInstanceOf(ResearchUnavailableError);
        expect(provider.lookup).toHaveBeenCalledTimes(1);
    });

    it('cools down a rate-limited provider across research invocations', async () => {
        vi.useFakeTimers();
        const provider = createResearchProvider();
        provider.lookup
            .mockRejectedValueOnce(
                new ResearchAttemptError('rate_limited', { retryAfterMs: 5_000 }),
            )
            .mockResolvedValueOnce({ candidates: [candidate] });
        const gateway = new BoundedResearchGateway([provider], gatewayOptions, createLogger());

        await expect(
            gateway.research({ claimId: 'claim-1', claimText: 'A claim.', scope: researchScope }),
        ).rejects.toMatchObject({ code: 'research_unavailable' });

        await expect(
            gateway.research({
                claimId: 'claim-2',
                claimText: 'Another claim.',
                scope: researchScope,
            }),
        ).rejects.toMatchObject({ code: 'research_unavailable', attempts: [] });
        expect(provider.lookup).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(5_000);
        await expect(
            gateway.research({
                claimId: 'claim-3',
                claimText: 'A third claim.',
                scope: researchScope,
            }),
        ).resolves.toMatchObject({ candidates: [candidate] });
        expect(provider.lookup).toHaveBeenCalledTimes(2);
    });

    it('aborts an overdue provider call and reports a safe unavailable error', async () => {
        vi.useFakeTimers();
        const provider = createResearchProvider();
        let attemptSignal: AbortSignal | undefined;
        provider.lookup.mockImplementation(async (_request, signal) => {
            attemptSignal = signal;
            return new Promise<never>(() => {});
        });
        const gateway = new BoundedResearchGateway(
            [provider],
            { ...gatewayOptions, budget: { ...gatewayOptions.budget, maxAttempts: 1 } },
            createLogger(),
        );

        const pending = gateway.research({
            claimId: 'claim-1',
            claimText: 'A claim.',
            scope: researchScope,
        });
        const rejected = expect(pending).rejects.toMatchObject({
            code: 'research_unavailable',
            attempts: [{ outcome: 'timeout' }],
        });
        await vi.advanceTimersByTimeAsync(gatewayOptions.budget.attemptTimeoutMs);

        await rejected;
        expect(attemptSignal?.aborted).toBe(true);
    });

    it('stops on an unexpected provider fault without exposing its details', async () => {
        const provider = createResearchProvider();
        provider.lookup.mockRejectedValue(new Error('private Tavily credential'));
        const logger = createLogger();
        const gateway = new BoundedResearchGateway([provider], gatewayOptions, logger);

        await expect(
            gateway.research({ claimId: 'claim-1', claimText: 'A claim.', scope: researchScope }),
        ).rejects.toBeInstanceOf(ResearchInternalFailureError);
        expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('private Tavily credential');
    });
});

describe('Tavily research provider', () => {
    it('maps Tavily content and safe source metadata into neutral candidates', async () => {
        const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
            new Response(
                JSON.stringify({
                    results: [
                        {
                            content: 'A concise search snippet.',
                            raw_content: '  Full source content for the claim.  ',
                            title: 'Research source',
                            url: 'https://www.example.com/research#section',
                        },
                    ],
                }),
                { headers: { 'content-type': 'application/json' }, status: 200 },
            ),
        );
        const provider = new TavilyResearchProvider(
            'tavily-test',
            'private-key',
            fetcher,
            () => new Date('2026-01-02T03:04:05.000Z'),
        );

        const result = await provider.lookup(
            {
                excludeDomains: [],
                includeDomains: ['example.com'],
                maxContentCharacters: 1_000,
                maxResults: 3,
                query: 'A confirmed claim.',
            },
            new AbortController().signal,
        );

        expect(result.candidates[0]).toMatchObject({
            content: 'Full source content for the claim.',
            source: {
                publisher: 'example.com',
                retrievedAt: new Date('2026-01-02T03:04:05.000Z'),
                sourceUrl: 'https://www.example.com/research',
                title: 'Research source',
            },
        });
        expect(result.candidates[0]?.source.contentChecksum).toMatch(/^sha256:[a-f0-9]{64}$/);

        const [, init] = fetcher.mock.calls[0] ?? [];
        expect(init?.headers).toMatchObject({ Authorization: 'Bearer private-key' });
        expect(JSON.parse(String(init?.body))).toMatchObject({
            include_domains: ['example.com'],
            include_raw_content: true,
            max_results: 3,
            query: 'A confirmed claim.',
            search_depth: 'basic',
        });
    });

    it('normalizes provider HTTP failures without reading their bodies', async () => {
        const fetcher = vi
            .fn<typeof fetch>()
            .mockResolvedValue(new Response('private provider error', { status: 429 }));
        const provider = new TavilyResearchProvider('tavily-test', 'private-key', fetcher);

        await expect(
            provider.lookup(
                {
                    excludeDomains: [],
                    includeDomains: [],
                    maxContentCharacters: 1_000,
                    maxResults: 3,
                    query: 'A confirmed claim.',
                },
                new AbortController().signal,
            ),
        ).rejects.toMatchObject({ code: 'research_attempt_rate_limited' });
    });
});

const researchScope: ResearchScope = {
    excludeDomains: [],
    includeDomains: ['example.com'],
    maxContentCharacters: 1_000,
    maxResults: 3,
};

const gatewayOptions: ResearchGatewayOptions = {
    budget: {
        attemptTimeoutMs: 1_000,
        maxAttempts: 2,
        totalTimeoutMs: 3_000,
    },
    maxClaimCharacters: 2_000,
    maxContentCharacters: 1_000,
    maxResults: 3,
    retryDelayMs: 0,
};

const candidate: ResearchCandidate = {
    content: 'A source-backed candidate.',
    source: {
        contentChecksum: 'sha256:source',
        publisher: 'example.com',
        retrievedAt: new Date('2026-01-02T03:04:05.000Z'),
        sourceUrl: 'https://example.com/source',
        title: 'Example source',
    },
};

function createResearchProvider(
    id = 'example-primary',
    provider = 'example',
): ResearchProvider & {
    lookup: ReturnType<typeof vi.fn<ResearchProvider['lookup']>>;
} {
    return {
        id,
        lookup: vi.fn<ResearchProvider['lookup']>().mockResolvedValue({
            candidates: [candidate],
        }),
        provider,
    };
}

function createLogger() {
    return {
        info: vi.fn(),
        warn: vi.fn(),
    };
}
