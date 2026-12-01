import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { Asset, Pitch } from '@/server/pitches/domain/entities';
import { AssetAlreadyRegisteredError, PitchIncompleteError } from '@/server/pitches/domain/errors';
import {
    assertPitchReadyForVerification,
    assertPitchTransition,
} from '@/server/pitches/domain/lifecycle';
import type { DraftPitchUpdates, PitchRepository } from '@/server/pitches/domain/repositories';

import type { PitchesDatabaseExecutor } from './database';
import type { PitchesTable } from './tables';

type PitchRow = Selectable<PitchesTable>;

/** Persists pitch lifecycle state and optional deck metadata through Kysely. */
export class KyselyPitchRepository implements PitchRepository {
    private readonly database: PitchesDatabaseExecutor;

    public constructor(database: PitchesDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Creates a draft pitch and, when supplied, its deck asset in one transaction.
     *
     * The deferred pitch-to-asset foreign key lets the pitch establish the ownership path
     * before the asset policy evaluates the asset insert. The unit of work supplies the
     * transaction that makes both records one durable operation.
     *
     * @param userId User identifier owning the pitch.
     * @param textInput Optional founder-provided pitch text.
     * @param fundraisingAmount Optional fundraising amount during draft intake.
     * @param fundraisingCurrency Optional currency for the fundraising amount.
     * @param fundraisingUse Optional intended use of the fundraising amount.
     * @param deckAsset Optional prepared deck metadata.
     * @returns The persisted pitch.
     */
    public async create(
        userId: string,
        textInput: string | null,
        fundraisingAmount: string | null,
        fundraisingCurrency: string | null,
        fundraisingUse: string | null,
        deckAsset?: Omit<Asset, 'createdAt' | 'id' | 'updatedAt'>,
        equityPercentage: string | null = null,
        valuationTerms: string | null = null,
    ): Promise<Pitch> {
        // Reserve one ID for both rows. The deferred FK permits the pitch to be inserted first,
        // which establishes the ownership path required by the asset RLS policy.
        const deckAssetId = deckAsset === undefined ? null : randomUUID();
        const pitchRow = await this.database
            .withSchema('turing_app')
            .insertInto('pitches')
            .values({
                id: randomUUID(),
                user_id: userId,
                deck_asset_id: deckAssetId,
                text_input: textInput,
                equity_percentage: equityPercentage,
                fundraising_amount: fundraisingAmount,
                fundraising_currency: fundraisingCurrency,
                fundraising_use: fundraisingUse,
                valuation_terms: valuationTerms,
                status: 'draft',
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        if (deckAsset !== undefined && deckAssetId !== null) {
            const now = new Date();
            try {
                await this.database
                    .withSchema('turing_app')
                    .insertInto('assets')
                    .values({
                        id: deckAssetId,
                        byte_size: deckAsset.byteSize.toString(),
                        checksum: deckAsset.checksum,
                        upload_status: deckAsset.uploadStatus,
                        media_type: deckAsset.mediaType,
                        original_filename: deckAsset.originalFilename,
                        storage_key: deckAsset.storageKey,
                        storage_provider: deckAsset.storageProvider,
                        created_at: now,
                        updated_at: now,
                    })
                    .executeTakeFirstOrThrow();
            } catch (error: unknown) {
                throw mapPitchPersistenceError(error);
            }
        }

        return mapPitch(pitchRow);
    }

    /**
     * Updates a draft pitch while preserving its identity.
     *
     * @param pitchId Pitch identifier.
     * @param updates Draft fields to change. Omitted values remain unchanged.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    public async updateDraft(
        pitchId: string,
        updates: DraftPitchUpdates,
    ): Promise<Pitch | undefined> {
        const current = await this.findById(pitchId);
        if (current === undefined) {
            return undefined;
        }

        assertPitchTransition(current.status, 'draft');
        const textInput = updates.textInput === undefined ? current.textInput : updates.textInput;

        if (textInput === null && current.deckAssetId === null) {
            throw new PitchIncompleteError();
        }

        const row = await this.database
            .withSchema('turing_app')
            .updateTable('pitches')
            .set({
                ...(updates.textInput !== undefined && { text_input: updates.textInput }),
                ...(updates.fundraisingAmount !== undefined && {
                    fundraising_amount: updates.fundraisingAmount,
                }),
                ...(updates.fundraisingCurrency !== undefined && {
                    fundraising_currency: updates.fundraisingCurrency,
                }),
                ...(updates.fundraisingUse !== undefined && {
                    fundraising_use: updates.fundraisingUse,
                }),
                ...(updates.equityPercentage !== undefined && {
                    equity_percentage: updates.equityPercentage,
                }),
                ...(updates.valuationTerms !== undefined && {
                    valuation_terms: updates.valuationTerms,
                }),
                updated_at: new Date(),
            })
            .where('id', '=', pitchId)
            .where('status', '=', 'draft')
            .returningAll()
            .executeTakeFirst();

        if (row === undefined) {
            throw new Error('The draft pitch changed before it could be updated.');
        }

        return mapPitch(row);
    }

    /**
     * Replaces the deck metadata attached to a draft pitch.
     *
     * @param pitchId Pitch identifier.
     * @param deckAsset Prepared replacement deck metadata.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    public async replaceDeck(
        pitchId: string,
        deckAsset: Omit<Asset, 'createdAt' | 'id' | 'updatedAt'>,
    ): Promise<Pitch | undefined> {
        const current = await this.findById(pitchId);
        if (current === undefined) {
            return undefined;
        }

        assertPitchTransition(current.status, 'draft');
        const assetId = randomUUID();
        const now = new Date();

        // Update the pitch before inserting the asset so its RLS policy can resolve ownership.
        // The deferred FK permits the referenced asset row to be inserted afterward.
        const row = await this.database
            .withSchema('turing_app')
            .updateTable('pitches')
            .set({ deck_asset_id: assetId, updated_at: now })
            .where('id', '=', pitchId)
            .where('status', '=', 'draft')
            .returningAll()
            .executeTakeFirst();

        if (row === undefined) {
            throw new Error('The draft pitch changed before its deck could be replaced.');
        }

        await this.database
            .withSchema('turing_app')
            .insertInto('assets')
            .values({
                byte_size: deckAsset.byteSize.toString(),
                checksum: deckAsset.checksum,
                created_at: now,
                id: assetId,
                media_type: deckAsset.mediaType,
                original_filename: deckAsset.originalFilename,
                storage_key: deckAsset.storageKey,
                storage_provider: deckAsset.storageProvider,
                updated_at: now,
                upload_status: deckAsset.uploadStatus,
            })
            .executeTakeFirstOrThrow();

        if (current.deckAssetId !== null) {
            await this.database
                .withSchema('turing_app')
                .deleteFrom('assets')
                .where('id', '=', current.deckAssetId)
                .execute();
        }

        return mapPitch(row);
    }

    /**
     * Verifies a draft pitch and prevents further pitch edits.
     *
     * @param pitchId Pitch identifier.
     * @returns The verified pitch, or undefined when it is not visible.
     */
    public async verify(pitchId: string): Promise<Pitch | undefined> {
        const current = await this.findById(pitchId);
        if (current === undefined) {
            return undefined;
        }

        assertPitchTransition(current.status, 'verified');
        assertPitchReadyForVerification(current);
        const row = await this.database
            .withSchema('turing_app')
            .updateTable('pitches')
            .set({ status: 'verified', updated_at: new Date() })
            .where('id', '=', pitchId)
            .where('status', '=', 'draft')
            .returningAll()
            .executeTakeFirst();

        if (row === undefined) {
            throw new Error('The draft pitch changed before it could be verified.');
        }

        return mapPitch(row);
    }

    /**
     * Finds a pitch visible to the authenticated user.
     *
     * @param pitchId Pitch identifier.
     * @returns The pitch when it belongs to the current user.
     */
    public async findById(pitchId: string): Promise<Pitch | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('pitches')
            .selectAll()
            .where('id', '=', pitchId)
            .executeTakeFirst();

        return row === undefined ? undefined : mapPitch(row);
    }

    /**
     * Lists pitches visible to the authenticated user.
     *
     * @returns The user's pitches ordered from newest to oldest.
     */
    public async list(): Promise<ReadonlyArray<Pitch>> {
        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('pitches')
            .selectAll()
            .orderBy('created_at', 'desc')
            .execute();

        return rows.map(mapPitch);
    }
}

function mapPitchPersistenceError(error: unknown): Error {
    if (typeof error === 'object' && error !== null) {
        const code = 'code' in error ? error.code : undefined;
        const constraint = 'constraint' in error ? error.constraint : undefined;

        if (code === '23505' && constraint === 'assets_storage_key_unique') {
            return new AssetAlreadyRegisteredError();
        }
    }

    return error instanceof Error ? error : new Error('Pitch persistence failed.');
}

function mapPitch(row: PitchRow): Pitch {
    return {
        id: row.id,
        userId: row.user_id,
        deckAssetId: row.deck_asset_id,
        status: row.status,
        fundraisingAmount: row.fundraising_amount,
        fundraisingCurrency: row.fundraising_currency,
        fundraisingUse: row.fundraising_use,
        equityPercentage: row.equity_percentage,
        valuationTerms: row.valuation_terms,
        textInput: row.text_input,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
