import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { NewPitch, Pitch } from '../domain/entities';
import { AssetAlreadyRegisteredError } from '../domain/errors';
import type { PitchRepository } from '../domain/repositories';

import type { PitchesDatabaseExecutor } from './database';
import type { PitchesTable } from './tables';

type PitchRow = Selectable<PitchesTable>;

/** Persists immutable pitches and their optional deck metadata through Kysely. */
export class KyselyPitchRepository implements PitchRepository {
    private readonly database: PitchesDatabaseExecutor;

    public constructor(database: PitchesDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Creates an immutable pitch and, when supplied, its deck asset in one transaction.
     *
     * The deferred pitch-to-asset foreign key lets the pitch establish the ownership path
     * before the asset policy evaluates the asset insert. The unit of work supplies the
     * transaction that makes both records one durable operation.
     *
     * @param input Pitch and optional deck metadata.
     * @returns The persisted pitch.
     */
    public async create(input: NewPitch): Promise<Pitch> {
        const deckAssetId = input.deckAsset === undefined ? null : randomUUID();
        const pitchRow = await this.database
            .withSchema('turing_app')
            .insertInto('pitches')
            .values({
                deck_asset_id: deckAssetId,
                fundraising_amount: input.fundraisingAmount,
                fundraising_currency: input.fundraisingCurrency,
                fundraising_use: input.fundraisingUse,
                id: randomUUID(),
                text_input: input.textInput,
                user_id: input.userId,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        if (input.deckAsset !== undefined && deckAssetId !== null) {
            const now = new Date();
            try {
                await this.database
                    .withSchema('turing_app')
                    .insertInto('assets')
                    .values({
                        byte_size: input.deckAsset.byteSize.toString(),
                        checksum: input.deckAsset.checksum,
                        created_at: now,
                        id: deckAssetId,
                        media_type: input.deckAsset.mediaType,
                        original_filename: input.deckAsset.originalFilename,
                        storage_key: input.deckAsset.storageKey,
                        storage_provider: input.deckAsset.storageProvider,
                        updated_at: now,
                        upload_status: 'pending',
                    })
                    .executeTakeFirstOrThrow();
            } catch (error: unknown) {
                throw mapPitchPersistenceError(error);
            }
        }

        return mapPitch(pitchRow);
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
        fundraisingAmount: row.fundraising_amount,
        fundraisingCurrency: row.fundraising_currency,
        fundraisingUse: row.fundraising_use,
        id: row.id,
        textInput: row.text_input,
        userId: row.user_id,
    };
}
