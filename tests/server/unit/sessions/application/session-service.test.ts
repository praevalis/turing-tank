import { describe, expect, it, vi } from 'vitest';

import type { InvestorDefinition } from '@/server/investors/domain/entities';
import type { InvestorDefinitionRepository } from '@/server/investors/domain/repositories';
import type { SessionUnitOfWork } from '@/server/sessions/application/session-ports';
import { SessionService } from '@/server/sessions/application/session-service';
import type { Session } from '@/server/sessions/domain/entities';
import type {
    SessionInvestorDefinitionRepository,
    SessionRepository,
} from '@/server/sessions/domain/repositories';

describe('session service', () => {
    it('starts an intake session through the authenticated transaction', async () => {
        const session = createSession();
        const sessions = createRepository(session);
        const definitions = createInvestorDefinitions();
        const sessionInvestorDefinitions = createSessionInvestorDefinitionRepository(definitions);
        const service = new SessionService(
            createUnitOfWork(
                sessions,
                createInvestorDefinitionRepository(definitions),
                sessionInvestorDefinitions,
            ),
        );

        await expect(service.start('user-id')).resolves.toMatchObject({
            investorPanel: expect.arrayContaining([
                expect.objectContaining({ investorKey: 'market-and-growth' }),
                expect.objectContaining({
                    investorKey: 'product-technology-and-defensibility',
                }),
                expect.objectContaining({ investorKey: 'capital-and-execution' }),
            ]),
            session,
        });
        expect(sessions.create).toHaveBeenCalledWith('user-id', BigInt(600_000));
        expect(sessionInvestorDefinitions.createMany).toHaveBeenCalledWith(
            'session-id',
            expect.arrayContaining(['investor-market', 'investor-product', 'investor-capital']),
        );
    });

    it('activates a review session through the authenticated transaction', async () => {
        const session = {
            ...createSession(),
            pitchId: 'pitch-id',
            startedAt: new Date('2026-01-01T00:00:01.000Z'),
            status: 'active' as const,
        };
        const sessions = createRepository(session);
        const service = new SessionService(createUnitOfWork(sessions));

        await expect(service.activate('user-id', 'session-id', 'pitch-id')).resolves.toEqual(
            session,
        );
        expect(sessions.activate).toHaveBeenCalledWith('session-id', 'pitch-id');
    });

    it('begins founder review with a draft pitch', async () => {
        const session = { ...createSession(), pitchId: 'pitch-id', status: 'review' as const };
        const sessions = createRepository(session);
        const service = new SessionService(createUnitOfWork(sessions));

        await expect(service.beginReview('user-id', 'session-id')).resolves.toEqual(session);
        expect(sessions.beginReview).toHaveBeenCalledWith('session-id');
    });

    it('returns no session when the repository cannot see it', async () => {
        const sessions: SessionRepository = {
            attachDraftPitch: vi.fn(async () => undefined),
            activate: vi.fn(async () => undefined),
            beginReview: vi.fn(async () => undefined),
            create: vi.fn(async () => createSession()),
            findById: vi.fn(async () => undefined),
            findByIdForUpdate: vi.fn(async () => undefined),
            advanceRevision: vi.fn(async () => undefined),
            readActiveDuration: vi.fn(async () => undefined),
            updateActiveTimer: vi.fn(async () => undefined),
        };
        const service = new SessionService(createUnitOfWork(sessions));

        await expect(service.get('other-user-id', 'session-id')).resolves.toBeUndefined();
        expect(sessions.findById).toHaveBeenCalledWith('session-id');
    });
});

function createSession(): Session {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        activeBudgetMs: BigInt(600_000),
        activeDurationMs: BigInt(0),
        activeTimerStartedAt: null,
        completedAt: null,
        createdAt: now,
        id: 'session-id',
        pitchId: null,
        revision: BigInt(0),
        startedAt: null,
        status: 'intake',
        updatedAt: now,
        userId: 'user-id',
    };
}

function createRepository(session: Session): SessionRepository {
    return {
        attachDraftPitch: vi.fn(async () => session),
        activate: vi.fn(async () => session),
        beginReview: vi.fn(async () => session),
        create: vi.fn(async () => session),
        findById: vi.fn(async () => session),
        findByIdForUpdate: vi.fn(async () => session),
        advanceRevision: vi.fn(async () => session),
        readActiveDuration: vi.fn(async () => session.activeDurationMs),
        updateActiveTimer: vi.fn(async () => session),
    };
}

function createUnitOfWork(
    sessions: SessionRepository,
    investorDefinitions: InvestorDefinitionRepository = createInvestorDefinitionRepository(
        createInvestorDefinitions(),
    ),
    sessionInvestorDefinitions: SessionInvestorDefinitionRepository = createSessionInvestorDefinitionRepository(
        createInvestorDefinitions(),
    ),
): SessionUnitOfWork {
    return {
        run: async <Result>(
            _userId: string,
            operation: (repositories: {
                investorDefinitions: InvestorDefinitionRepository;
                sessionInvestorDefinitions: SessionInvestorDefinitionRepository;
                sessions: SessionRepository;
            }) => Promise<Result>,
        ): Promise<Result> =>
            operation({
                investorDefinitions,
                sessionInvestorDefinitions,
                sessions,
            }),
    };
}

function createInvestorDefinitions(): ReadonlyArray<InvestorDefinition> {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return [
        createInvestorDefinition('investor-market', 'market-and-growth', 'Market & Growth', now),
        createInvestorDefinition(
            'investor-product',
            'product-technology-and-defensibility',
            'Product, Technology & Defensibility',
            now,
        ),
        createInvestorDefinition(
            'investor-capital',
            'capital-and-execution',
            'Capital & Execution',
            now,
        ),
    ];
}

function createInvestorDefinition(
    id: string,
    investorKey: string,
    displayName: string,
    now: Date,
): InvestorDefinition {
    return {
        createdAt: now,
        displayName,
        id,
        investorKey,
        lifecycleStatus: 'active',
        profileDescription: `${displayName} profile`,
        publicFocus: `${displayName} focus`,
        revision: 1,
        updatedAt: now,
    };
}

function createInvestorDefinitionRepository(
    definitions: ReadonlyArray<InvestorDefinition>,
): InvestorDefinitionRepository {
    return {
        findActiveByIds: vi.fn(async (ids: ReadonlyArray<string>) =>
            definitions.filter((definition) => ids.includes(definition.id)),
        ),
        findByIds: vi.fn(async (ids: ReadonlyArray<string>) =>
            definitions.filter((definition) => ids.includes(definition.id)),
        ),
        listActive: vi.fn(async () => definitions),
    };
}

function createSessionInvestorDefinitionRepository(
    definitions: ReadonlyArray<InvestorDefinition>,
): SessionInvestorDefinitionRepository {
    return {
        createMany: vi.fn(
            async (_sessionId: string, investorDefinitionIds: ReadonlyArray<string>) =>
                investorDefinitionIds.length,
        ),
        listBySessionId: vi.fn(async () =>
            definitions.map((definition, index) => ({
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
                id: `session-investor-${index}`,
                investorDefinitionId: definition.id,
                sessionId: 'session-id',
            })),
        ),
    };
}
