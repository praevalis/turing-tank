import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IdentityDatabase } from '@/server/identity/persistence/database';
import { KyselyIdentityUnitOfWork } from '@/server/identity/persistence/unit-of-work';
import { AssetAlreadyRegisteredError } from '@/server/pitches/domain/errors';
import type { PitchesDatabase } from '@/server/pitches/persistence/database';
import { KyselyPitchUnitOfWork } from '@/server/pitches/persistence/unit-of-work';
import { createDatabaseClient } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '@tests/fixtures/postgres';

describe('pitch repositories integration', () => {
    let testDatabase: TestDatabase | undefined;
    let identityDatabase: DatabaseConnection<IdentityDatabase> | undefined;
    let pitchesDatabase: DatabaseConnection<PitchesDatabase> | undefined;
    let identityUnitOfWork: KyselyIdentityUnitOfWork | undefined;
    let pitchesUnitOfWork: KyselyPitchUnitOfWork | undefined;

    beforeAll(async () => {
        const startedDatabase = await startTestDatabase();
        testDatabase = startedDatabase;
        identityDatabase = createDatabaseClient<IdentityDatabase>(startedDatabase.applicationUrl);
        pitchesDatabase = createDatabaseClient<PitchesDatabase>(startedDatabase.applicationUrl);
        identityUnitOfWork = new KyselyIdentityUnitOfWork(identityDatabase);
        pitchesUnitOfWork = new KyselyPitchUnitOfWork(pitchesDatabase);
    }, 120_000);

    afterAll(async () => {
        await pitchesDatabase?.destroy();
        await identityDatabase?.destroy();
        if (testDatabase !== undefined) {
            await stopTestDatabase(testDatabase);
        }
    }, 120_000);

    it('persists text pitches and initially unverified claims', async () => {
        const owner = await createUser('text-pitch');
        const context = getContext();

        const result = await context.pitchesUnitOfWork.run(
            owner.id,
            async ({ claims, pitches }) => {
                const pitch = await pitches.create({
                    fundraisingAmount: '100000.50',
                    fundraisingCurrency: 'USD',
                    fundraisingUse: 'Hire two engineers',
                    textInput: 'We help independent clinics reduce missed appointments.',
                    userId: owner.id,
                });
                const claim = await claims.create({
                    claimKind: 'customer',
                    claimText: 'Independent clinics lose revenue to missed appointments.',
                    pitchId: pitch.id,
                });

                return {
                    claim,
                    listedClaims: await claims.listByPitchId(pitch.id),
                    listedPitches: await pitches.list(),
                    pitch,
                };
            },
        );

        expect(result.pitch).toMatchObject({
            deckAssetId: null,
            fundraisingAmount: '100000.50',
            fundraisingCurrency: 'USD',
            textInput: 'We help independent clinics reduce missed appointments.',
            userId: owner.id,
        });
        expect(result.listedPitches).toHaveLength(1);
        expect(result.claim).toMatchObject({
            claimKind: 'customer',
            claimText: 'Independent clinics lose revenue to missed appointments.',
            pitchId: result.pitch.id,
            verificationStatus: 'unverified',
        });
        expect(result.listedClaims).toEqual([result.claim]);
    });

    it('persists deck metadata and protects pitch descendants by owner', async () => {
        const owner = await createUser('deck-owner');
        const otherUser = await createUser('other-owner');
        const context = getContext();

        const pitch = await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
            pitches.create({
                deckAsset: {
                    byteSize: BigInt(4_096),
                    checksum: 'sha256:deck-checksum',
                    mediaType: 'application/pdf',
                    originalFilename: 'pitch-deck.pdf',
                    storageKey: `pitches/${owner.id}/pitch-deck.pdf`,
                    storageProvider: 'test',
                },
                fundraisingAmount: '250000',
                fundraisingCurrency: 'USD',
                fundraisingUse: 'Launch in three cities',
                textInput: null,
                userId: owner.id,
            }),
        );

        const ownerView = await context.pitchesUnitOfWork.run(owner.id, async ({ assets }) => {
            if (pitch.deckAssetId === null) {
                throw new Error('The deck asset was not attached to the pitch.');
            }

            return assets.findById(pitch.deckAssetId);
        });
        const otherUserView = await context.pitchesUnitOfWork.run(
            otherUser.id,
            async ({ assets, pitches }) => ({
                asset:
                    pitch.deckAssetId === null
                        ? undefined
                        : await assets.findById(pitch.deckAssetId),
                pitch: await pitches.findById(pitch.id),
                pitches: await pitches.list(),
            }),
        );

        expect(ownerView).toMatchObject({
            byteSize: BigInt(4_096),
            checksum: 'sha256:deck-checksum',
            originalFilename: 'pitch-deck.pdf',
            uploadStatus: 'pending',
        });
        expect(otherUserView).toEqual({ asset: undefined, pitch: undefined, pitches: [] });
    });

    it('does not expose an update path for immutable pitches at the database role', async () => {
        const owner = await createUser('immutable-pitch');
        const context = getContext();
        const pitch = await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
            pitches.create({
                fundraisingAmount: '50000',
                fundraisingCurrency: 'USD',
                fundraisingUse: 'Validate demand',
                textInput: 'A focused pitch.',
                userId: owner.id,
            }),
        );

        await expect(
            context.pitchesDatabase
                .withSchema('turing_app')
                .updateTable('pitches')
                .set({ text_input: 'An altered pitch.' })
                .where('id', '=', pitch.id)
                .execute(),
        ).rejects.toThrow(/permission denied/i);
    });

    it('translates duplicate asset storage locations into a domain conflict', async () => {
        const owner = await createUser('duplicate-asset');
        const context = getContext();
        const deckAsset = {
            byteSize: BigInt(4_096),
            checksum: 'sha256:duplicate-checksum',
            mediaType: 'application/pdf',
            originalFilename: 'pitch-deck.pdf',
            storageKey: `pitches/${owner.id}/duplicate-deck.pdf`,
            storageProvider: 'test',
        };

        await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
            pitches.create({
                deckAsset,
                fundraisingAmount: '250000',
                fundraisingCurrency: 'USD',
                fundraisingUse: 'Launch in three cities',
                textInput: null,
                userId: owner.id,
            }),
        );

        await expect(
            context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
                pitches.create({
                    deckAsset,
                    fundraisingAmount: '250000',
                    fundraisingCurrency: 'USD',
                    fundraisingUse: 'Launch in three cities',
                    textInput: null,
                    userId: owner.id,
                }),
            ),
        ).rejects.toBeInstanceOf(AssetAlreadyRegisteredError);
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
    } & { identityDatabase: DatabaseConnection<IdentityDatabase> } {
        if (
            identityDatabase === undefined ||
            pitchesDatabase === undefined ||
            identityUnitOfWork === undefined ||
            pitchesUnitOfWork === undefined
        ) {
            throw new Error('The pitch integration database was not initialized.');
        }

        return { identityDatabase, identityUnitOfWork, pitchesDatabase, pitchesUnitOfWork };
    }
});
