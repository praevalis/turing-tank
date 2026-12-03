import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { IdentityDatabase } from '@/server/identity/persistence/database';
import { KyselyIdentityUnitOfWork } from '@/server/identity/persistence/unit-of-work';
import {
    AssetAlreadyRegisteredError,
    PitchStateConflictError,
} from '@/server/pitches/domain/errors';
import type { PitchesDatabase } from '@/server/pitches/persistence/database';
import { KyselyPitchUnitOfWork } from '@/server/pitches/persistence/unit-of-work';
import { createDatabaseClient, runInAuthenticatedTransaction } from '@/server/platform/database';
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

    it('persists text pitches and claims awaiting confirmation', async () => {
        const owner = await createUser('text-pitch');
        const context = getContext();

        const result = await context.pitchesUnitOfWork.run(
            owner.id,
            async ({ claims, pitches }) => {
                const pitch = await pitches.create(
                    owner.id,
                    'We help independent clinics reduce missed appointments.',
                    '100000.50',
                    'USD',
                    'Hire two engineers',
                    undefined,
                    '12.5',
                    'Pre-money valuation',
                );
                const claimCount = await claims.createMany(pitch.id, [
                    {
                        claimKind: 'customer',
                        claimText: 'Independent clinics lose revenue to missed appointments.',
                    },
                ]);

                return {
                    claimCount,
                    listedClaims: await claims.listByPitchId(pitch.id),
                    listedPitches: await pitches.list(),
                    pitch,
                };
            },
        );

        expect(result.pitch).toMatchObject({
            deckAssetId: null,
            equityPercentage: '12.5',
            fundraisingAmount: '100000.50',
            fundraisingCurrency: 'USD',
            textInput: 'We help independent clinics reduce missed appointments.',
            userId: owner.id,
            valuationTerms: 'Pre-money valuation',
        });
        expect(result.listedPitches).toHaveLength(1);
        expect(result.claimCount).toBe(1);
        expect(result.listedClaims).toHaveLength(1);
        expect(result.listedClaims[0]).toMatchObject({
            claimKind: 'customer',
            claimText: 'Independent clinics lose revenue to missed appointments.',
            pitchId: result.pitch.id,
            confirmationStatus: 'pending',
        });
    });

    it('preserves correction history and distinguishes explicit rejection', async () => {
        const owner = await createUser('claim-review');
        const context = getContext();

        const result = await context.pitchesUnitOfWork.run(
            owner.id,
            async ({ claims, pitches }) => {
                const pitch = await pitches.create(
                    owner.id,
                    'A focused founder pitch.',
                    '100000',
                    'USD',
                    'Hiring',
                );
                await claims.createMany(pitch.id, [
                    { claimKind: 'customer', claimText: 'Clinics use the product.' },
                    { claimKind: 'traction', claimText: 'Retention is improving.' },
                ]);
                const initialClaims = await claims.listByPitchId(pitch.id);
                const predecessor = initialClaims[0];
                const explicitRejection = initialClaims[1];
                if (predecessor === undefined || explicitRejection === undefined) {
                    throw new Error('The claim fixtures were not persisted.');
                }

                const successor = await claims.createSuccessor(
                    pitch.id,
                    predecessor.id,
                    'Independent clinics use the product weekly.',
                );
                await claims.reject(pitch.id, explicitRejection.id);
                const confirmed = await claims.confirmCurrent(pitch.id);

                return {
                    claims: await claims.listByPitchId(pitch.id),
                    confirmed,
                    predecessor,
                    successor,
                    explicitRejection,
                };
            },
        );

        const oldClaim = result.claims.find((claim) => claim.id === result.predecessor.id);
        const rejectedClaim = result.claims.find(
            (claim) => claim.id === result.explicitRejection.id,
        );
        expect(oldClaim).toMatchObject({
            confirmationStatus: 'rejected',
            supersededByClaimId: result.successor.id,
        });
        expect(rejectedClaim).toMatchObject({
            confirmationStatus: 'rejected',
            supersededByClaimId: null,
        });
        expect(result.confirmed.find((claim) => claim.id === result.successor.id)).toMatchObject({
            confirmationStatus: 'confirmed',
            supersededByClaimId: null,
        });
    });

    it('persists deck metadata, supports draft review, and protects pitch descendants by owner', async () => {
        const owner = await createUser('deck-owner');
        const otherUser = await createUser('other-owner');
        const context = getContext();

        const pitch = await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
            pitches.create(owner.id, null, '250000', 'USD', 'Launch in three cities', {
                byteSize: BigInt(4_096),
                checksum: 'sha256:deck-checksum',
                mediaType: 'application/pdf',
                originalFilename: 'pitch-deck.pdf',
                storageKey: `pitches/${owner.id}/pitch-deck.pdf`,
                storageProvider: 'test',
                uploadStatus: 'pending',
            }),
        );

        const ownerView = await context.pitchesUnitOfWork.run(
            owner.id,
            async ({ assets, claims, pitches }) => {
                if (pitch.deckAssetId === null) {
                    throw new Error('The deck asset was not attached to the pitch.');
                }

                const asset = await assets.updateUploadStatus(pitch.deckAssetId, 'ready');
                const claimCount = await claims.createMany(pitch.id, [
                    {
                        claimKind: 'traction',
                        claimText: 'Customer retention improves after automated reminders.',
                    },
                ]);
                const updatedDraft = await pitches.updateDraft(pitch.id, {
                    equityPercentage: '10',
                    fundraisingAmount: '275000',
                    fundraisingCurrency: 'USD',
                    fundraisingUse: 'Launch in three cities',
                    textInput: 'Customer and market text from the deck.',
                    valuationTerms: 'Post-money valuation',
                });
                const verified = await pitches.verify(pitch.id);

                return { asset, claimCount, updatedDraft, verified };
            },
        );
        const otherUserView = await context.pitchesUnitOfWork.run(
            otherUser.id,
            async ({ assets, claims, pitches }) => ({
                asset:
                    pitch.deckAssetId === null
                        ? undefined
                        : await assets.findById(pitch.deckAssetId),
                claims: await claims.listByPitchId(pitch.id),
                pitch: await pitches.findById(pitch.id),
                pitches: await pitches.list(),
            }),
        );

        expect(ownerView.asset).toMatchObject({
            byteSize: BigInt(4_096),
            checksum: 'sha256:deck-checksum',
            originalFilename: 'pitch-deck.pdf',
            uploadStatus: 'ready',
        });
        expect(ownerView.claimCount).toBe(1);
        expect(ownerView.updatedDraft).toMatchObject({
            fundraisingAmount: '275000',
            equityPercentage: '10',
            status: 'draft',
            textInput: 'Customer and market text from the deck.',
            valuationTerms: 'Post-money valuation',
        });
        expect(ownerView.verified).toMatchObject({
            fundraisingAmount: '275000',
            equityPercentage: '10',
            status: 'verified',
            textInput: 'Customer and market text from the deck.',
            valuationTerms: 'Post-money valuation',
        });
        expect(otherUserView).toEqual({
            asset: undefined,
            claims: [],
            pitch: undefined,
            pitches: [],
        });
    });

    it('rejects changes after founder verification', async () => {
        const owner = await createUser('immutable-pitch');
        const context = getContext();
        const pitch = await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
            pitches.create(owner.id, 'A focused pitch.', '50000', 'USD', 'Validate demand'),
        );
        await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) => pitches.verify(pitch.id));

        await expect(
            context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
                pitches.updateDraft(pitch.id, { textInput: 'An altered pitch.' }),
            ),
        ).rejects.toBeInstanceOf(PitchStateConflictError);

        await expect(
            runInAuthenticatedTransaction(context.pitchesDatabase, owner.id, (transaction) =>
                transaction
                    .withSchema('turing_app')
                    .updateTable('pitches')
                    .set({ text_input: 'An altered pitch.' })
                    .where('id', '=', pitch.id)
                    .execute(),
            ),
        ).rejects.toThrow(/verified pitches cannot be changed/i);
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
            uploadStatus: 'pending' as const,
        };

        await context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
            pitches.create(owner.id, null, '250000', 'USD', 'Launch in three cities', deckAsset),
        );

        await expect(
            context.pitchesUnitOfWork.run(owner.id, ({ pitches }) =>
                pitches.create(
                    owner.id,
                    null,
                    '250000',
                    'USD',
                    'Launch in three cities',
                    deckAsset,
                ),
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
