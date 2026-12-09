import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IdentityDatabase } from '@/server/identity/persistence/database';
import { KyselyIdentityUnitOfWork } from '@/server/identity/persistence/unit-of-work';
import type { PitchesDatabase } from '@/server/pitches/persistence/database';
import { KyselyPitchUnitOfWork } from '@/server/pitches/persistence/unit-of-work';
import { createDatabaseClient } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import { SessionService } from '@/server/sessions/application/session-service';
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
    let sessionsUnitOfWork: KyselySessionUnitOfWork | undefined;

    beforeAll(async () => {
        const startedDatabase = await startTestDatabase();
        testDatabase = startedDatabase;
        identityDatabase = createDatabaseClient<IdentityDatabase>(startedDatabase.applicationUrl);
        pitchesDatabase = createDatabaseClient<PitchesDatabase>(startedDatabase.applicationUrl);
        sessionsDatabase = createDatabaseClient<SessionsDatabase>(startedDatabase.applicationUrl);
        identityUnitOfWork = new KyselyIdentityUnitOfWork(identityDatabase);
        pitchesUnitOfWork = new KyselyPitchUnitOfWork(pitchesDatabase);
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

    async function createUser(label: string): Promise<{ id: string }> {
        const context = getContext();
        const email = `${label}-${randomUUID()}@example.com`;
        const user = await context.identityUnitOfWork.run(({ users }) =>
            users.create(email, `Test ${label}`),
        );

        return { id: user.id };
    }

    function getContext(): {
        identityUnitOfWork: KyselyIdentityUnitOfWork;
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
            pitchesUnitOfWork === undefined ||
            sessionsUnitOfWork === undefined
        ) {
            throw new Error('The session integration database was not initialized.');
        }

        return {
            identityUnitOfWork,
            pitchesDatabase,
            pitchesUnitOfWork,
            sessionsDatabase,
            sessionsUnitOfWork,
        };
    }
});
