import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { Asset, Pitch } from '@/server/pitches/domain/entities';
import { AssetAlreadyRegisteredError } from '@/server/pitches/domain/errors';
import { assertPitchTransition } from '@/server/pitches/domain/lifecycle';
import type { PitchRepository } from '@/server/pitches/domain/repositories';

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
     * @param fundraisingAmount Required fundraising amount.
     * @param fundraisingCurrency Currency for the fundraising amount.
     * @param fundraisingUse Intended use of the fundraising amount.
     * @param deckAsset Optional prepared deck metadata.
     * @returns The persisted pitch.
     */
    public async create(
        userId: string,
        textInput: string | null,
        fundraisingAmount: string,
        fundraisingCurrency: string,
        fundraisingUse: string,
        deckAsset?: Omit<Asset, 'createdAt' | 'id' | 'updatedAt'>,
        equityPercentage: string | null = null,
        valuationTerms: string | null = null,
    ): Promise<Pitch> {
        const deckAssetId = deckAsset === undefined ? null : randomUUID();
        const pitchRow = await this.database
            .withSchema('turing_app')
            .insertInto('pitches')
            .values({
                deck_asset_id: deckAssetId,
                equity_percentage: equityPercentage,
                fundraising_amount: fundraisingAmount,
                fundraising_currency: fundraisingCurrency,
                fundraising_use: fundraisingUse,
                id: randomUUID(),
                status: 'draft',
                text_input: textInput,
                user_id: userId,
                valuation_terms: valuationTerms,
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
                        byte_size: deckAsset.byteSize.toString(),
                        checksum: deckAsset.checksum,
                        created_at: now,
                        id: deckAssetId,
                        media_type: deckAsset.mediaType,
                        original_filename: deckAsset.originalFilename,
                        storage_key: deckAsset.storageKey,
                        storage_provider: deckAsset.storageProvider,
                        updated_at: now,
                        upload_status: deckAsset.uploadStatus,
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
     * @param textInput Optional founder-provided pitch text.
     * @param fundraisingAmount Required fundraising amount.
     * @param fundraisingCurrency Currency for the fundraising amount.
     * @param fundraisingUse Intended use of the fundraising amount.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    public async updateDraft(
        pitchId: string,
        textInput: string | null,
        fundraisingAmount: string,
        fundraisingCurrency: string,
        fundraisingUse: string,
        equityPercentage: string | null = null,
        valuationTerms: string | null = null,
    ): Promise<Pitch | undefined> {
        const current = await this.findById(pitchId);
        if (current === undefined) {
            return undefined;
        }

        assertPitchTransition(current.status, 'draft');
        const row = await this.database
            .withSchema('turing_app')
            .updateTable('pitches')
            .set({
                fundraising_amount: fundraisingAmount,
                fundraising_currency: fundraisingCurrency,
                fundraising_use: fundraisingUse,
                equity_percentage: equityPercentage,
                text_input: textInput,
                valuation_terms: valuationTerms,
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

interface PostgresConstraintError {
    code: string;
    constraint?: string;
}

function mapPitchPersistenceError(error: unknown): Error {
    if (
        isPostgresConstraintError(error) &&
        error.code === '23505' &&
        error.constraint === 'assets_storage_key_unique'
    ) {
        return new AssetAlreadyRegisteredError();
    }

    return error instanceof Error ? error : new Error('Pitch persistence failed.');
}

function isPostgresConstraintError(error: unknown): error is PostgresConstraintError {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof error.code === 'string' &&
        (!('constraint' in error) ||
            error.constraint === undefined ||
            typeof error.constraint === 'string')
    );
}

function mapPitch(row: PitchRow): Pitch {
    return {
        createdAt: row.created_at,
        deckAssetId: row.deck_asset_id,
        equityPercentage: row.equity_percentage,
        fundraisingAmount: row.fundraising_amount,
        fundraisingCurrency: row.fundraising_currency,
        fundraisingUse: row.fundraising_use,
        id: row.id,
        status: row.status,
        textInput: row.text_input,
        updatedAt: row.updated_at,
        userId: row.user_id,
        valuationTerms: row.valuation_terms,
    };
}
