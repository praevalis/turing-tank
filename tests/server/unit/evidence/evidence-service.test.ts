import { describe, expect, it, vi } from 'vitest';

import type {
    EvidenceRepositorySet,
    EvidenceUnitOfWork,
} from '@/server/evidence/application/evidence-ports';
import {
    EvidenceService,
    type EvidenceRecord,
} from '@/server/evidence/application/evidence-service';
import type { EvidenceClaim, EvidenceItem, Source } from '@/server/evidence/domain/entities';
import type {
    EvidenceClaimRepository,
    EvidenceItemRepository,
    SourceRepository,
} from '@/server/evidence/domain/repositories';
import type { ResearchGateway } from '@/server/evidence/research/ports/research-gateway';
import type {
    ResearchCandidate,
    ResearchResult,
    ResearchScope,
} from '@/server/evidence/research/types';
import type { Claim } from '@/server/pitches/domain/entities';
import type { Session } from '@/server/sessions/domain/entities';

describe('evidence service', () => {
    it('researches only a current confirmed claim in the visible session pitch', async () => {
        const claim = createClaim();
        const gateway = createGateway();
        const repositories = createRepositories({ claim });
        const service = new EvidenceService(createUnitOfWork(repositories), gateway);

        await expect(
            service.researchClaim('user-id', 'session-id', 'claim-id', researchScope),
        ).resolves.toEqual({ result: researchResult, status: 'researched' });
        expect(gateway.research).toHaveBeenCalledWith({
            claimId: 'claim-id',
            claimText: claim.claimText,
            scope: researchScope,
        });
    });

    it('reuses accepted claim evidence without invoking the research gateway', async () => {
        const evidence = createEvidenceRecord();
        const gateway = createGateway();
        const repositories = createRepositories({ claim: createClaim(), evidence: [evidence] });
        const service = new EvidenceService(createUnitOfWork(repositories), gateway);

        await expect(
            service.researchClaim('user-id', 'session-id', 'claim-id', researchScope),
        ).resolves.toEqual({ evidence: [evidence], status: 'reused' });
        expect(gateway.research).not.toHaveBeenCalled();
    });

    it('derives claim research status from accepted evidence', async () => {
        const repositories = createRepositories({
            claim: createClaim(),
            evidence: [createEvidenceRecord()],
        });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        await expect(service.getResearchStatus('user-id', 'session-id')).resolves.toEqual({
            claims: [{ claimId: 'claim-id', evidenceCount: 1, status: 'verified' }],
            sessionId: 'session-id',
        });
    });

    it('reports a current claim as unverified when no evidence is accepted', async () => {
        const repositories = createRepositories({ claim: createClaim() });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        await expect(service.getResearchStatus('user-id', 'session-id')).resolves.toEqual({
            claims: [{ claimId: 'claim-id', evidenceCount: 0, status: 'unverified' }],
            sessionId: 'session-id',
        });
    });

    it('rejects a session evidence read when the session is inaccessible', async () => {
        const repositories = createRepositories({ claim: createClaim(), sessionVisible: false });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        await expect(
            service.getSessionEvidence('user-id', 'missing-session'),
        ).rejects.toMatchObject({
            code: 'evidence_session_not_found',
        });
    });

    it('persists only selected candidates with their explicit evidence classifications', async () => {
        const claim = createClaim();
        const firstCandidate = createCandidate('first');
        const secondCandidate = createCandidate('second');
        const repositories = createRepositories({ claim });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        const result = await service.acceptResearch('user-id', {
            result: {
                ...researchResult,
                candidates: [firstCandidate, secondCandidate],
            },
            acceptedCandidates: [
                {
                    candidateIndex: 0,
                    evidenceKind: 'fact',
                    relationshipKind: 'supports',
                },
                {
                    candidateIndex: 1,
                    evidenceKind: 'estimate',
                    relationshipKind: 'challenges',
                },
            ],
            sessionId: 'session-id',
        });

        expect(result.status).toBe('accepted');
        expect(result.accepted).toHaveLength(2);
        expect(repositories.sources.create).toHaveBeenNthCalledWith(
            1,
            firstCandidate.source.sourceUrl,
            firstCandidate.source.title,
            firstCandidate.source.publisher,
            firstCandidate.source.retrievedAt,
            firstCandidate.source.contentChecksum,
        );
        expect(repositories.evidenceItems.create).toHaveBeenNthCalledWith(
            2,
            'session-id',
            'source-2',
            secondCandidate.content,
            'estimate',
        );
        expect(repositories.evidenceClaims.create).toHaveBeenNthCalledWith(
            2,
            'evidence-item-2',
            'claim-id',
            'challenges',
        );
    });

    it('leaves a claim unverified when research has no accepted candidates', async () => {
        const repositories = createRepositories({ claim: createClaim() });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        await expect(
            service.acceptResearch('user-id', {
                result: { ...researchResult, candidates: [] },
                acceptedCandidates: [],
                sessionId: 'session-id',
            }),
        ).resolves.toEqual({ accepted: [], status: 'unverified' });
        expect(repositories.sources.create).not.toHaveBeenCalled();
        expect(repositories.evidenceItems.create).not.toHaveBeenCalled();
        expect(repositories.evidenceClaims.create).not.toHaveBeenCalled();
    });

    it('returns existing claim evidence when another agent accepted it first', async () => {
        const evidence = createEvidenceRecord();
        const repositories = createRepositories({ claim: createClaim(), evidence: [evidence] });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        await expect(
            service.acceptResearch('user-id', {
                result: researchResult,
                acceptedCandidates: [
                    { candidateIndex: 0, evidenceKind: 'fact', relationshipKind: 'supports' },
                ],
                sessionId: 'session-id',
            }),
        ).resolves.toEqual({ accepted: [evidence], status: 'accepted' });
        expect(repositories.sessions.findByIdForUpdate).toHaveBeenCalledWith('session-id');
        expect(repositories.sources.create).not.toHaveBeenCalled();
        expect(repositories.evidenceItems.create).not.toHaveBeenCalled();
        expect(repositories.evidenceClaims.create).not.toHaveBeenCalled();
    });

    it('rejects a selected candidate that was not returned by research', async () => {
        const repositories = createRepositories({ claim: createClaim() });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        await expect(
            service.acceptResearch('user-id', {
                result: researchResult,
                acceptedCandidates: [
                    {
                        candidateIndex: 1,
                        evidenceKind: 'fact',
                        relationshipKind: 'supports',
                    },
                ],
                sessionId: 'session-id',
            }),
        ).rejects.toMatchObject({ code: 'evidence_research_result_invalid' });
        expect(repositories.sources.create).not.toHaveBeenCalled();
    });

    it('rejects selecting the same research candidate more than once', async () => {
        const repositories = createRepositories({ claim: createClaim() });
        const service = new EvidenceService(createUnitOfWork(repositories), createGateway());

        await expect(
            service.acceptResearch('user-id', {
                result: {
                    ...researchResult,
                    candidates: [createCandidate('duplicate')],
                },
                acceptedCandidates: [
                    { candidateIndex: 0, evidenceKind: 'fact', relationshipKind: 'supports' },
                    { candidateIndex: 0, evidenceKind: 'estimate', relationshipKind: 'challenges' },
                ],
                sessionId: 'session-id',
            }),
        ).rejects.toMatchObject({ code: 'evidence_research_result_invalid' });
        expect(repositories.sources.create).not.toHaveBeenCalled();
    });

    it('rejects research for a pending claim', async () => {
        const repositories = createRepositories({
            claim: createClaim({ confirmationStatus: 'pending' }),
        });
        const gateway = createGateway();
        const service = new EvidenceService(createUnitOfWork(repositories), gateway);

        await expect(
            service.researchClaim('user-id', 'session-id', 'claim-id', researchScope),
        ).rejects.toMatchObject({ code: 'evidence_claim_not_confirmed' });
        expect(gateway.research).not.toHaveBeenCalled();
    });
});

const researchScope: ResearchScope = {
    excludeDomains: [],
    includeDomains: ['example.com'],
    maxContentCharacters: 1_000,
    maxResults: 3,
};

const researchResult: ResearchResult = {
    attempts: [{ durationMs: 25, outcome: 'success', provider: 'tavily', providerId: 'primary' }],
    candidates: [createCandidate('default')],
    claimId: 'claim-id',
    provider: 'tavily',
    providerId: 'primary',
};

function createGateway(): ResearchGateway & {
    research: ReturnType<typeof vi.fn<ResearchGateway['research']>>;
} {
    return {
        research: vi.fn<ResearchGateway['research']>().mockResolvedValue(researchResult),
    };
}

function createRepositories(options: {
    claim: Claim;
    evidence?: ReadonlyArray<EvidenceRecord>;
    sessionVisible?: boolean;
}): EvidenceRepositorySet & {
    evidenceClaims: EvidenceClaimRepository & {
        create: ReturnType<typeof vi.fn<EvidenceClaimRepository['create']>>;
    };
    evidenceItems: EvidenceItemRepository & {
        create: ReturnType<typeof vi.fn<EvidenceItemRepository['create']>>;
    };
    sources: SourceRepository & {
        create: ReturnType<typeof vi.fn<SourceRepository['create']>>;
    };
} {
    let sourceNumber = 0;
    let evidenceItemNumber = 0;
    let evidenceClaimNumber = 0;
    const session = createSession();
    const sessionVisible = options.sessionVisible !== false;
    const sources: SourceRepository & {
        create: ReturnType<typeof vi.fn<SourceRepository['create']>>;
    } = {
        create: vi.fn(async (sourceUrl, title, publisher, retrievedAt, contentChecksum) => {
            sourceNumber += 1;
            return {
                contentChecksum,
                createdAt: retrievedAt,
                id: `source-${sourceNumber}`,
                publisher,
                retrievedAt,
                sourceUrl,
                title,
            } satisfies Source;
        }),
        listByIds: vi.fn(async () =>
            Array.from(
                new Map(
                    (options.evidence ?? []).map((record) => [record.source.id, record.source]),
                ).values(),
            ),
        ),
    };
    const evidenceItems: EvidenceItemRepository & {
        create: ReturnType<typeof vi.fn<EvidenceItemRepository['create']>>;
    } = {
        create: vi.fn(async (sessionId, sourceId, statement, evidenceKind) => {
            evidenceItemNumber += 1;
            return {
                createdAt: new Date('2026-01-02T03:04:05.000Z'),
                evidenceKind,
                id: `evidence-item-${evidenceItemNumber}`,
                sessionId,
                sourceId,
                statement,
            } satisfies EvidenceItem;
        }),
        listBySessionId: vi.fn(async () =>
            Array.from(
                new Map(
                    (options.evidence ?? []).map((record) => [
                        record.evidenceItem.id,
                        record.evidenceItem,
                    ]),
                ).values(),
            ),
        ),
    };
    const evidenceClaims: EvidenceClaimRepository & {
        create: ReturnType<typeof vi.fn<EvidenceClaimRepository['create']>>;
    } = {
        create: vi.fn(async (evidenceItemId, claimId, relationshipKind) => {
            evidenceClaimNumber += 1;
            return {
                claimId,
                createdAt: new Date('2026-01-02T03:04:05.000Z'),
                evidenceItemId,
                id: `evidence-claim-${evidenceClaimNumber}`,
                relationshipKind,
            } satisfies EvidenceClaim;
        }),
        createMany: vi.fn(async () => []),
        listByEvidenceItemIds: vi.fn(async () =>
            (options.evidence ?? []).map((record) => record.evidenceClaim),
        ),
        listByClaimId: vi.fn(async () => []),
        listByEvidenceItemId: vi.fn(async () => []),
    };

    return {
        claims: {
            confirmCurrent: vi.fn(async () => []),
            createMany: vi.fn(async () => 0),
            createSuccessor: vi.fn(async () => {
                throw new Error('Not implemented in this fixture.');
            }),
            listByPitchId: vi.fn(async () => [options.claim]),
            reject: vi.fn(async () => {
                throw new Error('Not implemented in this fixture.');
            }),
        },
        evidenceClaims,
        evidenceItems,
        sessions: {
            activate: vi.fn(async () => session),
            advanceRevision: vi.fn(async () => session),
            attachDraftPitch: vi.fn(async () => session),
            beginReview: vi.fn(async () => session),
            create: vi.fn(async () => session),
            findById: vi.fn(async () => (sessionVisible ? session : undefined)),
            findByIdForUpdate: vi.fn(async () => (sessionVisible ? session : undefined)),
            readActiveDuration: vi.fn(async () => session.activeDurationMs),
            updateActiveTimer: vi.fn(async () => session),
        },
        sources,
    };
}

function createUnitOfWork(repositories: EvidenceRepositorySet): EvidenceUnitOfWork {
    return {
        run: async <Result>(
            _userId: string,
            operation: (repositories: EvidenceRepositorySet) => Promise<Result>,
        ): Promise<Result> => operation(repositories),
    };
}

function createClaim(overrides: Partial<Claim> = {}): Claim {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        claimKind: 'customer',
        claimText: 'Independent clinics need fewer missed appointments.',
        confirmationStatus: 'confirmed',
        createdAt: now,
        id: 'claim-id',
        pitchId: 'pitch-id',
        supersededByClaimId: null,
        updatedAt: now,
        ...overrides,
    };
}

function createSession(): Session {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        activeBudgetMs: BigInt(600_000),
        activeDurationMs: BigInt(0),
        activeTimerStartedAt: null,
        completedAt: null,
        createdAt: now,
        id: 'session-id',
        pitchId: 'pitch-id',
        revision: BigInt(0),
        startedAt: now,
        status: 'active',
        updatedAt: now,
        userId: 'user-id',
    };
}

function createCandidate(label: string): ResearchCandidate {
    return {
        content: `Source-backed statement ${label}.`,
        source: {
            contentChecksum: `sha256:${label}`,
            publisher: 'example.com',
            retrievedAt: new Date('2026-01-02T03:04:05.000Z'),
            sourceUrl: `https://example.com/${label}`,
            title: `Example ${label} source`,
        },
    };
}

function createEvidenceRecord(): EvidenceRecord {
    const createdAt = new Date('2026-01-03T03:04:05.000Z');
    return {
        evidenceClaim: {
            claimId: 'claim-id',
            createdAt,
            evidenceItemId: 'evidence-item-existing',
            id: 'evidence-claim-existing',
            relationshipKind: 'supports',
        },
        evidenceItem: {
            createdAt,
            evidenceKind: 'fact',
            id: 'evidence-item-existing',
            sessionId: 'session-id',
            sourceId: 'source-existing',
            statement: 'Independent clinics report fewer missed appointments.',
        },
        source: {
            contentChecksum: 'sha256:existing',
            createdAt,
            id: 'source-existing',
            publisher: 'example.com',
            retrievedAt: createdAt,
            sourceUrl: 'https://example.com/existing',
            title: 'Existing source',
        },
    };
}
