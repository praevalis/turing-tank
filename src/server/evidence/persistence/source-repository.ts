import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { Source } from '@/server/evidence/domain/entities';
import type { SourceRepository } from '@/server/evidence/domain/repositories';

import type { EvidenceDatabaseExecutor } from './database';
import type { SourcesTable } from './tables';

type SourceRow = Selectable<SourcesTable>;

/** Persists provenance metadata for external references. */
export class KyselySourceRepository implements SourceRepository {
    private readonly database: EvidenceDatabaseExecutor;

    public constructor(database: EvidenceDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Persists source metadata.
     *
     * @param sourceUrl Source URL.
     * @param title Source title.
     * @param publisher Source publisher.
     * @param retrievedAt Retrieval timestamp.
     * @param contentChecksum Checksum of the retrieved source content.
     * @returns The persisted source.
     */
    public async create(
        sourceUrl: string,
        title: string,
        publisher: string,
        retrievedAt: Date,
        contentChecksum: string,
    ): Promise<Source> {
        const row = await this.database
            .withSchema('turing_app')
            .insertInto('sources')
            .values({
                id: randomUUID(),
                source_url: sourceUrl,
                title,
                publisher,
                retrieved_at: retrievedAt,
                content_checksum: contentChecksum,
                created_at: new Date(),
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        return mapSource(row);
    }

    /**
     * Lists provenance metadata for the supplied source identifiers.
     *
     * @param sourceIds Source identifiers.
     * @returns Sources ordered by identifier.
     */
    public async listByIds(sourceIds: ReadonlyArray<string>): Promise<ReadonlyArray<Source>> {
        if (sourceIds.length === 0) {
            return [];
        }

        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('sources')
            .selectAll()
            .where('id', 'in', sourceIds)
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapSource);
    }
}

function mapSource(row: SourceRow): Source {
    return {
        contentChecksum: row.content_checksum,
        createdAt: row.created_at,
        id: row.id,
        publisher: row.publisher,
        retrievedAt: row.retrieved_at,
        sourceUrl: row.source_url,
        title: row.title,
    };
}
