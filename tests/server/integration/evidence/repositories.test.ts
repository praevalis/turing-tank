import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
    EvidenceClaimRelationshipConflictError,
    EvidenceClaimSessionPitchConflictError,
    EvidenceSessionNotFoundError,
} from '@/server/evidence/domain/errors';
import type { EvidenceDatabase } from '@/server/evidence/persistence/database';
import { KyselyEvidenceUnitOfWork } from '@/server/evidence/persistence/unit-of-work';
import type { IdentityDatabase } from '@/server/identity/persistence/database';
import { KyselyIdentityUnitOfWork } from '@/server/identity/persistence/unit-of-work';
import type { PitchesDatabase } from '@/server/pitches/persistence/database';
import { KyselyPitchUnitOfWork } from '@/server/pitches/persistence/unit-of-work';
import { createDatabaseClient } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';
import type { SessionsDatabase } from '@/server/sessions/persistence/database';
import { KyselySessionUnitOfWork } from '@/server/sessions/persistence/session-unit-of-work';
import { startTestDatabase, stopTestDatabase, type TestDatabase } from '@tests/fixtures/postgres';

describe('evidence repositories integration', () => {
    let testDatabase: TestDatabase | undefined;
    let identityDatabase: DatabaseConnection<IdentityDatabase> | undefined;
    let evidenceDatabase: DatabaseConnection<EvidenceDatabase> | undefined;
    let pitchesDatabase: DatabaseConnection<PitchesDatabase> | undefined;
    let sessionsDatabase: DatabaseConnection<SessionsDatabase> | undefined;
    let identityUnitOfWork: KyselyIdentityUnitOfWork | undefined;
    let evidenceUnitOfWork: KyselyEvidenceUnitOfWork | undefined;
    let pitchesUnitOfWork: KyselyPitchUnitOfWork | undefined;
    let sessionsUnitOfWork: KyselySessionUnitOfWork | undefined;

    beforeAll(async () => {
        const startedDatabase = await startTestDatabase();
        testDatabase = startedDatabase;
        identityDatabase = createDatabaseClient<IdentityDatabase>(startedDatabase.applicationUrl);
        evidenceDatabase = createDatabaseClient<EvidenceDatabase>(startedDatabase.applicationUrl);
        pitchesDatabase = createDatabaseClient<PitchesDatabase>(startedDatabase.applicationUrl);
        sessionsDatabase = createDatabaseClient<SessionsDatabase>(startedDatabase.applicationUrl);
        identityUnitOfWork = new KyselyIdentityUnitOfWork(identityDatabase);
        evidenceUnitOfWork = new KyselyEvidenceUnitOfWork(evidenceDatabase);
        pitchesUnitOfWork = new KyselyPitchUnitOfWork(pitchesDatabase);
        sessionsUnitOfWork = new KyselySessionUnitOfWork(sessionsDatabase);
    }, 120_000);

    afterAll(async () => {
        await evidenceDatabase?.destroy();
        await sessionsDatabase?.destroy();
        await pitchesDatabase?.destroy();
        await identityDatabase?.destroy();
        if (testDatabase !== undefined) {
            await stopTestDatabase(testDatabase);
        }
    }, 120_000);

    it('persists provenance-backed evidence with multiple claim relationships', async () => {
        const owner = await createUser('evidence-owner');
        const context = getContext();
        const prepared = await createActiveSession(owner.id, 'evidence-shared');

        const result = await context.evidenceUnitOfWork.run(
            owner.id,
            async ({ evidenceClaims, evidenceItems, sources }) => {
                const source = await sources.create(
                    'https://example.com/research/customer-demand',
                    'Customer demand research',
                    'Example Research Publisher',
                    new Date('2026-01-02T03:04:05.000Z'),
                    'sha256:evidence-source',
                );
                const evidenceItem = await evidenceItems.create(
                    prepared.session.id,
                    source.id,
                    'Independent clinics report a measurable reduction in missed appointments.',
                    'fact',
                );
                const supportingRelationship = await evidenceClaims.create(
                    evidenceItem.id,
                    getClaim(prepared.claims, 0).id,
                    'supports',
                );
                const challengingRelationship = await evidenceClaims.create(
                    evidenceItem.id,
                    getClaim(prepared.claims, 1).id,
                    'challenges',
                );

                return {
                    claimRelationships: [supportingRelationship, challengingRelationship],
                    evidenceItem,
                    evidenceItems: await evidenceItems.listBySessionId(prepared.session.id),
                    evidenceRecords: {
                        relationships: await evidenceClaims.listByEvidenceItemIds([
                            evidenceItem.id,
                        ]),
                        sources: await sources.listByIds([source.id]),
                    },
                    source,
                    storedRelationships: await evidenceClaims.listByEvidenceItemId(evidenceItem.id),
                    supportingRelationships: await evidenceClaims.listByEvidenceItemId(
                        evidenceItem.id,
                        'supports',
                    ),
                    challengingClaimRelationships: await evidenceClaims.listByClaimId(
                        getClaim(prepared.claims, 1).id,
                        'challenges',
                    ),
                };
            },
        );

        expect(result.evidenceItem).toMatchObject({
            evidenceKind: 'fact',
            sessionId: prepared.session.id,
            statement: 'Independent clinics report a measurable reduction in missed appointments.',
        });
        expect(result.source).toMatchObject({
            contentChecksum: 'sha256:evidence-source',
            publisher: 'Example Research Publisher',
            sourceUrl: 'https://example.com/research/customer-demand',
        });
        expect(result.claimRelationships).toEqual([
            expect.objectContaining({
                claimId: getClaim(prepared.claims, 0).id,
                relationshipKind: 'supports',
            }),
            expect.objectContaining({
                claimId: getClaim(prepared.claims, 1).id,
                relationshipKind: 'challenges',
            }),
        ]);

        expect(result.storedRelationships).toEqual(result.claimRelationships);
        expect(result.supportingRelationships).toEqual([result.claimRelationships[0]]);
        expect(result.challengingClaimRelationships).toEqual([result.claimRelationships[1]]);
        expect(result.evidenceItems).toEqual([result.evidenceItem]);
        expect(result.evidenceRecords.relationships).toEqual(result.claimRelationships);
        expect(result.evidenceRecords.sources).toEqual([result.source]);

        for (const evidenceKind of ['estimate', 'opinion'] as const) {
            await context.evidenceUnitOfWork.run(owner.id, async ({ evidenceItems, sources }) => {
                const source = createSource(evidenceKind);
                const persistedSource = await sources.create(
                    source.sourceUrl,
                    source.title,
                    source.publisher,
                    source.retrievedAt,
                    source.contentChecksum,
                );
                await evidenceItems.create(
                    prepared.session.id,
                    persistedSource.id,
                    `${evidenceKind} evidence for the same session.`,
                    evidenceKind,
                );
            });
        }

        await expect(
            context.evidenceUnitOfWork.run(owner.id, ({ evidenceItems }) =>
                evidenceItems.listBySessionId(prepared.session.id),
            ),
        ).resolves.toEqual([
            expect.objectContaining({ evidenceKind: 'fact' }),
            expect.objectContaining({ evidenceKind: 'estimate' }),
            expect.objectContaining({ evidenceKind: 'opinion' }),
        ]);
        await expect(
            context.evidenceUnitOfWork.run(owner.id, ({ evidenceItems }) =>
                evidenceItems.listBySessionId(prepared.session.id, 'estimate'),
            ),
        ).resolves.toEqual([expect.objectContaining({ evidenceKind: 'estimate' })]);
    });

    it('does not expose or accept evidence through another founder session', async () => {
        const owner = await createUser('evidence-private-owner');
        const otherUser = await createUser('evidence-private-other');
        const context = getContext();
        const prepared = await createActiveSession(owner.id, 'evidence-private');
        const sourceData = createSource('private');
        const source = await context.evidenceUnitOfWork.run(owner.id, ({ sources }) =>
            sources.create(
                sourceData.sourceUrl,
                sourceData.title,
                sourceData.publisher,
                sourceData.retrievedAt,
                sourceData.contentChecksum,
            ),
        );

        await expect(
            context.evidenceUnitOfWork.run(otherUser.id, ({ evidenceItems }) =>
                evidenceItems.listBySessionId(prepared.session.id),
            ),
        ).resolves.toEqual([]);

        await expect(
            context.evidenceUnitOfWork.run(otherUser.id, ({ evidenceItems }) =>
                evidenceItems.create(
                    prepared.session.id,
                    source.id,
                    'Private evidence should not be writable by another founder.',
                    'fact',
                ),
            ),
        ).rejects.toBeInstanceOf(EvidenceSessionNotFoundError);
    });

    it('rejects duplicate claim relationships within one batch', async () => {
        const owner = await createUser('evidence-duplicate-owner');
        const context = getContext();
        const prepared = await createActiveSession(owner.id, 'evidence-duplicate');
        const sourceData = createSource('duplicate');

        const result = await context.evidenceUnitOfWork.run(
            owner.id,
            async ({ evidenceItems, sources }) => {
                const source = await sources.create(
                    sourceData.sourceUrl,
                    sourceData.title,
                    sourceData.publisher,
                    sourceData.retrievedAt,
                    sourceData.contentChecksum,
                );
                return evidenceItems.create(
                    prepared.session.id,
                    source.id,
                    'Evidence with duplicate relationships.',
                    'fact',
                );
            },
        );

        await expect(
            context.evidenceUnitOfWork.run(owner.id, ({ evidenceClaims }) =>
                evidenceClaims.createMany(result.id, [
                    { claimId: getClaim(prepared.claims, 0).id, relationshipKind: 'supports' },
                    { claimId: getClaim(prepared.claims, 0).id, relationshipKind: 'related' },
                ]),
            ),
        ).rejects.toBeInstanceOf(EvidenceClaimRelationshipConflictError);
    });

    it('rejects a claim relationship that crosses session pitches', async () => {
        const owner = await createUser('evidence-pitch-scope-owner');
        const context = getContext();
        const firstSession = await createActiveSession(owner.id, 'evidence-pitch-scope-first');
        const secondSession = await createActiveSession(owner.id, 'evidence-pitch-scope-second');
        const firstClaim = getClaim(firstSession.claims, 0);
        const secondClaim = getClaim(secondSession.claims, 0);

        await expect(
            context.evidenceUnitOfWork.run(
                owner.id,
                async ({ evidenceClaims, evidenceItems, sources }) => {
                    const source = await sources.create(
                        'https://example.com/research/pitch-scope',
                        'Pitch scope source',
                        'Example Publisher',
                        new Date('2026-01-02T03:04:05.000Z'),
                        'sha256:pitch-scope',
                    );
                    const evidenceItem = await evidenceItems.create(
                        firstSession.session.id,
                        source.id,
                        'Evidence belongs to the first session pitch.',
                        'fact',
                    );

                    await evidenceClaims.create(evidenceItem.id, secondClaim.id, 'supports');
                },
            ),
        ).rejects.toBeInstanceOf(EvidenceClaimSessionPitchConflictError);

        await expect(
            context.evidenceUnitOfWork.run(owner.id, ({ evidenceItems }) =>
                evidenceItems.listBySessionId(firstSession.session.id),
            ),
        ).resolves.toEqual([]);
        expect(firstClaim.id).not.toBe(secondClaim.id);
    });

    async function createUser(label: string): Promise<{ id: string }> {
        const context = getContext();
        const email = `${label}-${randomUUID()}@example.com`;
        const user = await context.identityUnitOfWork.run(({ users }) =>
            users.create(email, `Test ${label}`),
        );

        return { id: user.id };
    }

    async function createActiveSession(
        userId: string,
        label: string,
    ): Promise<{ claims: ReadonlyArray<{ id: string }>; session: { id: string } }> {
        const context = getContext();
        const pitch = await context.pitchesUnitOfWork.run(userId, ({ pitches }) =>
            pitches.create(userId, `${label} pitch`, '100000', 'USD', 'Validate customer demand'),
        );
        await context.pitchesUnitOfWork.run(userId, async ({ claims }) => {
            await claims.createMany(pitch.id, [
                { claimKind: 'customer', claimText: `${label} customers need the product.` },
                { claimKind: 'traction', claimText: `${label} customers keep using the product.` },
            ]);
        });

        const session = await context.sessionsUnitOfWork.run(userId, ({ sessions }) =>
            sessions.create(userId),
        );
        await context.sessionsUnitOfWork.run(userId, ({ sessions }) =>
            sessions.attachDraftPitch(session.id, pitch.id),
        );
        await context.sessionsUnitOfWork.run(userId, ({ sessions }) =>
            sessions.beginReview(session.id),
        );
        await context.pitchesUnitOfWork.run(userId, async ({ claims, pitches }) => {
            await claims.confirmCurrent(pitch.id);
            await pitches.verify(pitch.id);
        });
        const activeSession = await context.sessionsUnitOfWork.run(userId, ({ sessions }) =>
            sessions.activate(session.id, pitch.id),
        );
        if (activeSession === undefined) {
            throw new Error('The evidence session fixture was not activated.');
        }

        const claims = await context.pitchesUnitOfWork.run(userId, ({ claims }) =>
            claims.listByPitchId(pitch.id),
        );

        return { claims, session: activeSession };
    }

    function createSource(label: string): {
        contentChecksum: string;
        publisher: string;
        retrievedAt: Date;
        sourceUrl: string;
        title: string;
    } {
        return {
            contentChecksum: `sha256:${label}`,
            publisher: 'Example Publisher',
            retrievedAt: new Date('2026-01-02T03:04:05.000Z'),
            sourceUrl: `https://example.com/${label}`,
            title: `${label} source`,
        };
    }

    function getClaim(claims: ReadonlyArray<{ id: string }>, index: number): { id: string } {
        const claim = claims[index];
        if (claim === undefined) {
            throw new Error('The evidence claim fixture was not persisted.');
        }

        return claim;
    }

    function getContext(): {
        evidenceDatabase: DatabaseConnection<EvidenceDatabase>;
        evidenceUnitOfWork: KyselyEvidenceUnitOfWork;
        identityDatabase: DatabaseConnection<IdentityDatabase>;
        identityUnitOfWork: KyselyIdentityUnitOfWork;
        pitchesDatabase: DatabaseConnection<PitchesDatabase>;
        pitchesUnitOfWork: KyselyPitchUnitOfWork;
        sessionsDatabase: DatabaseConnection<SessionsDatabase>;
        sessionsUnitOfWork: KyselySessionUnitOfWork;
    } {
        if (
            evidenceDatabase === undefined ||
            evidenceUnitOfWork === undefined ||
            identityDatabase === undefined ||
            identityUnitOfWork === undefined ||
            pitchesDatabase === undefined ||
            pitchesUnitOfWork === undefined ||
            sessionsDatabase === undefined ||
            sessionsUnitOfWork === undefined
        ) {
            throw new Error('The evidence integration database was not initialized.');
        }

        return {
            evidenceDatabase,
            evidenceUnitOfWork,
            identityDatabase,
            identityUnitOfWork,
            pitchesDatabase,
            pitchesUnitOfWork,
            sessionsDatabase,
            sessionsUnitOfWork,
        };
    }
});
