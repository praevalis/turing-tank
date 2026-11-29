import type { Selectable } from 'kysely';

import type { Asset } from '../domain/entities';
import type { AssetRepository } from '../domain/repositories';

import type { PitchesDatabaseExecutor } from './database';
import type { AssetsTable } from './tables';

type AssetRow = Selectable<AssetsTable>;

/** Reads private deck metadata through the pitch ownership path. */
export class KyselyAssetRepository implements AssetRepository {
    private readonly database: PitchesDatabaseExecutor;

    public constructor(database: PitchesDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Finds deck metadata visible to the authenticated user.
     *
     * @param assetId Asset identifier.
     * @returns The asset when it belongs to a visible pitch.
     */
    public async findById(assetId: string): Promise<Asset | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('assets')
            .selectAll()
            .where('id', '=', assetId)
            .executeTakeFirst();

        return row === undefined ? undefined : mapAsset(row);
    }
}

function mapAsset(row: AssetRow): Asset {
    return {
        byteSize: BigInt(row.byte_size),
        checksum: row.checksum,
        createdAt: row.created_at,
        id: row.id,
        mediaType: row.media_type,
        originalFilename: row.original_filename,
        storageKey: row.storage_key,
        storageProvider: row.storage_provider,
        updatedAt: row.updated_at,
        uploadStatus: row.upload_status,
    };
}
