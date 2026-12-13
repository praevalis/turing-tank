import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IdentityDatabase } from '@/server/identity/persistence/database';
import { KyselyIdentityUnitOfWork } from '@/server/identity/persistence/unit-of-work';
import { KyselySessionInteractionUnitOfWork } from '@/server/orchestration/persistence/session-interaction-unit-of-work';
import type { PitchesDatabase } from '@/server/pitches/persistence/database';
import { KyselyPitchUnitOfWork } from '@/server/pitches/persistence/unit-of-work';
import { createDatabaseClient } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import { SessionService } from '@/server/sessions/application/session-service';
import { SessionIdempotencyConflictError } from '@/server/sessions/domain/errors';
import type { SessionsDatabase } from '@/server/sessions/persistence/database';
import { KyselySessionUnitOfWork } from '@/server/sessions/persistence/session-unit-of-work';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '@tests/fixtures/postgres';

describe('session repositories integration', () => {
    let testDatabase: TestDatabase | undefined;
    let identityDatabase: DatabaseConnection<IdentityDatabase> | undefined;
    let pitchesDatabase: DatabaseConnection<PitchesDatabase> | undefined;
    let sessionsDatabase: DatabaseConnection<SessionsDatabase> | undefined;
    let identityUnitOfWork: KyselyIdentityUnitOfWork | undefined;
    let pitchesUnitOfWork: KyselyPitchUnitOfWork | undefined;
    let liveInteractionUnitOfWork: KyselySessionInteractionUnitOfWork | undefined;
    let sessionsUnitOfWork: KyselySessionUnitOfWork | undefined;

    beforeAll(async () => {
        const startedDatabase = await startTestDatabase();
        testDatabase = startedDatabase;
        identityDatabase = createDatabaseClient<IdentityDatabase>(startedDatabase.applicationUrl);
        pitchesDatabase = createDatabaseClient<PitchesDatabase>(startedDatabase.applicationUrl);
        sessionsDatabase = createDatabaseClient<SessionsDatabase>(startedDatabase.applicationUrl);
        identityUnitOfWork = new KyselyIdentityUnitOfWork(identityDatabase);
        pitchesUnitOfWork = new KyselyPitchUnitOfWork(pitchesDatabase);
        liveInteractionUnitOfWork = new KyselySessionInteractionUnitOfWork(sessionsDatabase);
        sessionsUnitOfWork = new KyselySessionUnitOfWork(sessionsDatabase);
    }, 120_000);

    afterAll(async () => {
        await sessionsDatabase?.destroy();
        await pitchesDatabase?.destroy();
        await identityDatabase?.destroy();
        if (testDatabase !== undefined) {
            await stopTestDatabase(testDatabase);
        }
    }, 120_000);

    it('keeps intake resumable until review and activates only after verification', async () => {
        const context = getContext();
        const owner = await createUser('session-owner');
        const session = await context.sessionsUnitOfWork.run(owner.id, ({ sessions }) =>
            sessions.create(owner.id),
        );
        const pitch = await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
            pitches.create(owner.id, 'A focused pitch.', '50000', 'USD', 'Validate demand'),
        );

        expect(session).toMatchObject({
            pitchId: null,
            startedAt: null,
            status: 'intake',
            userId: owner.id,
        });

        const review = await context.sessionsUnitOfWork.run(owner.id, ({ sessions }) =>
            sessions.attachDraftPitch(session.id, pitch.id),
        );
        expect(review).toMatchObject({ pitchId: pitch.id, status: 'intake' });

        const reviewSession = await context.sessionsUnitOfWork.run(owner.id, ({ sessions }) =>
            sessions.beginReview(session.id),
        );
        expect(reviewSession).toMatchObject({ pitchId: pitch.id, status: 'review' });

        await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) => pitches.verify(pitch.id));
        const active = await context.sessionsUnitOfWork.run(owner.id, ({ sessions }) =>
            sessions.activate(session.id, pitch.id),
        );

        expect(active).toMatchObject({
            pitchId: pitch.id,
            startedAt: expect.any(Date),
            status: 'active',
        });
    });

    it('does not expose another founder session', async () => {
        const context = getContext();
        const owner = await createUser('private-session-owner');
        const otherUser = await createUser('private-session-other');
        const session = await context.sessionsUnitOfWork.run(owner.id, ({ sessions }) =>
            sessions.create(owner.id),
        );

        await expect(
            context.sessionsUnitOfWork.run(otherUser.id, ({ sessions }) =>
                sessions.findById(session.id),
            ),
        ).resolves.toBeUndefined();
    });

    it('pins the initial investor panel when a session starts', async () => {
        const context = getContext();
        const owner = await createUser('panel-owner');
        const service = new SessionService(context.sessionsUnitOfWork);

        const result = await service.start(owner.id);

        expect(result.investorPanel.map((profile) => profile.investorKey)).toEqual(
            expect.arrayContaining([
                'market-and-growth',
                'product-technology-and-defensibility',
                'capital-and-execution',
            ]),
        );
        await expect(service.get(owner.id, result.session.id)).resolves.toMatchObject({
            investorPanel: expect.arrayContaining([
                expect.objectContaining({ investorKey: 'market-and-growth', revision: 1 }),
                expect.objectContaining({
                    investorKey: 'product-technology-and-defensibility',
                    revision: 1,
                }),
                expect.objectContaining({ investorKey: 'capital-and-execution', revision: 1 }),
            ]),
            session: expect.objectContaining({ id: result.session.id }),
        });
    });

    it('persists live interaction state with idempotency and active-time accounting', async () => {
        const context = getContext();
        const owner = await createUser('live-interaction-owner');
        const prepared = await createActiveSession(owner.id, 'live-interaction');
        const activeSession = prepared.session;

        const started = await context.liveInteractionUnitOfWork.run(owner.id, ({ sessions }) =>
            sessions.updateActiveTimer(activeSession.id, activeSession.revision, 'start'),
        );
        if (started === undefined) {
            throw new Error('The live interaction timer did not start.');
        }

        const paused = await context.liveInteractionUnitOfWork.run(owner.id, ({ sessions }) =>
            sessions.updateActiveTimer(activeSession.id, started.revision, 'pause'),
        );
        if (paused === undefined) {
            throw new Error('The live interaction timer did not pause.');
        }

        expect(paused.activeDurationMs).toBeGreaterThanOrEqual(BigInt(0));
        expect(paused.activeDurationMs).toBeLessThanOrEqual(paused.activeBudgetMs);
        expect(paused).toMatchObject({
            activeTimerStartedAt: null,
            revision: activeSession.revision + BigInt(2),
        });

        const persisted = await context.liveInteractionUnitOfWork.run(
            owner.id,
            async ({ decisions, events, executions, positionChanges }) => {
                const founderEvent = await events.create({
                    actorId: owner.id,
                    actorType: 'founder',
                    content: 'The founder described the customer evidence.',
                    sessionId: activeSession.id,
                });
                const investorEvent = await events.create({
                    actorId: prepared.investorId,
                    actorType: 'investor',
                    content: 'The investor challenged the retention claim.',
                    sessionId: activeSession.id,
                });
                if (founderEvent === undefined || investorEvent === undefined) {
                    throw new Error('The live interaction events were not persisted.');
                }

                const positionChange = await positionChanges.create({
                    changeReason: 'The founder supplied a stronger retention explanation.',
                    newPosition: 'interested',
                    previousPosition: 'pass',
                    sessionEventId: investorEvent.id,
                });
                const decision = await decisions.create({
                    outcome: 'interested',
                    rationale: "The evidence met the investor's current threshold.",
                    sessionEventId: founderEvent.id,
                });
                const firstExecution = await executions.createOrReuse({
                    idempotencyKey: 'live-command-1',
                    requestDigest: 'sha256:request-1',
                    requestKind: 'founder_response',
                    sessionId: activeSession.id,
                });
                if (firstExecution === undefined) {
                    throw new Error('The live interaction execution was not created.');
                }
                const reusedExecution = await executions.createOrReuse({
                    idempotencyKey: 'live-command-1',
                    requestDigest: 'sha256:request-1',
                    requestKind: 'founder_response',
                    sessionId: activeSession.id,
                });
                const runningExecution = await executions.claim({
                    claimToken: 'claim-token-1',
                    executionId: firstExecution.execution.id,
                    expectedRevision: firstExecution.execution.revision,
                    leaseSeconds: 60,
                    status: 'queued',
                });
                if (runningExecution === undefined) {
                    throw new Error('The live interaction execution did not start.');
                }
                const renewedClaim = await executions.renewClaim({
                    claimToken: 'claim-token-1',
                    executionId: runningExecution.id,
                    leaseSeconds: 60,
                });
                const completedExecution = await executions.updateStatus({
                    claimToken: 'claim-token-1',
                    completionReason: 'time_expired',
                    expectedRevision: runningExecution.revision,
                    executionId: runningExecution.id,
                    status: 'completed',
                });
                const staleUpdate = await executions.updateStatus({
                    expectedRevision: firstExecution.execution.revision,
                    executionId: firstExecution.execution.id,
                    status: 'completed',
                });

                return {
                    decision,
                    firstExecution,
                    founderEvent,
                    investorEvent,
                    positionChange,
                    reusedExecution,
                    renewedClaim,
                    completedExecution,
                    runningExecution,
                    staleUpdate,
                };
            },
        );

        expect(persisted.founderEvent.content).toContain('customer evidence');
        expect(persisted.positionChange).toMatchObject({ newPosition: 'interested' });
        expect(persisted.decision).toMatchObject({ outcome: 'interested' });
        expect(persisted.firstExecution.reused).toBe(false);
        expect(persisted.reusedExecution).toMatchObject({ reused: true });
        expect(persisted.runningExecution).toMatchObject({
            claimToken: 'claim-token-1',
            status: 'running',
            revision: BigInt(1),
        });
        expect(persisted.renewedClaim).toBe(true);
        expect(persisted.completedExecution).toMatchObject({
            completionReason: 'time_expired',
            status: 'completed',
            revision: BigInt(2),
        });
        expect(persisted.staleUpdate).toBeUndefined();

        await expect(
            context.liveInteractionUnitOfWork.run(owner.id, ({ executions }) =>
                executions.createOrReuse({
                    idempotencyKey: 'live-command-1',
                    requestDigest: 'sha256:different-request',
                    requestKind: 'founder_response',
                    sessionId: activeSession.id,
                }),
            ),
        ).rejects.toBeInstanceOf(SessionIdempotencyConflictError);

        const otherUser = await createUser('live-interaction-other');
        await expect(
            context.liveInteractionUnitOfWork.run(otherUser.id, ({ events }) =>
                events.listBySessionId(activeSession.id),
            ),
        ).resolves.toEqual([]);
    });

    async function createUser(label: string): Promise<{ id: string }> {
        const context = getContext();
        const email = `${label}-${randomUUID()}@example.com`;
        const user = await context.identityUnitOfWork.run(({ users }) =>
            users.create(email, `Test ${label}`),
        );

        return { id: user.id };
    }

    async function createActiveSession(userId: string, label: string) {
        const context = getContext();
        const pitch = await context.pitchesUnitOfWork.run(userId, ({ pitches }) =>
            pitches.create(userId, `${label} pitch`, '100000', 'USD', 'Validate demand'),
        );
        const sessionService = new SessionService(context.sessionsUnitOfWork, BigInt(10_000));
        const started = await sessionService.start(userId);
        const session = started.session;
        await context.sessionsUnitOfWork.run(userId, ({ sessions }) =>
            sessions.attachDraftPitch(session.id, pitch.id),
        );
        await context.sessionsUnitOfWork.run(userId, ({ sessions }) =>
            sessions.beginReview(session.id),
        );
        await context.pitchesUnitOfWork.run(userId, ({ pitches }) => pitches.verify(pitch.id));
        const activeSession = await context.sessionsUnitOfWork.run(userId, ({ sessions }) =>
            sessions.activate(session.id, pitch.id),
        );
        if (activeSession === undefined) {
            throw new Error('The live interaction session was not activated.');
        }

        const investor = started.investorPanel[0];
        if (investor === undefined) {
            throw new Error('The live interaction investor panel was not selected.');
        }

        return { investorId: investor.id, session: activeSession };
    }

    function getContext(): {
        identityUnitOfWork: KyselyIdentityUnitOfWork;
        liveInteractionUnitOfWork: KyselySessionInteractionUnitOfWork;
        pitchesDatabase: DatabaseConnection<PitchesDatabase>;
        pitchesUnitOfWork: KyselyPitchUnitOfWork;
        sessionsDatabase: DatabaseConnection<SessionsDatabase>;
        sessionsUnitOfWork: KyselySessionUnitOfWork;
    } {
        if (
            identityDatabase === undefined ||
            pitchesDatabase === undefined ||
            sessionsDatabase === undefined ||
            identityUnitOfWork === undefined ||
            liveInteractionUnitOfWork === undefined ||
            pitchesUnitOfWork === undefined ||
            sessionsUnitOfWork === undefined
        ) {
            throw new Error('The session integration database was not initialized.');
        }

        return {
            identityUnitOfWork,
            liveInteractionUnitOfWork,
            pitchesDatabase,
            pitchesUnitOfWork,
            sessionsDatabase,
            sessionsUnitOfWork,
        };
    }
});
