import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { EvidenceItem } from '@/server/evidence/domain/entities';
import type { EvidenceKind } from '@/server/evidence/domain/enums';
import { EvidenceSessionNotFoundError } from '@/server/evidence/domain/errors';
import type { EvidenceItemRepository } from '@/server/evidence/domain/repositories';

import type { EvidenceDatabaseExecutor } from './database';
import type { EvidenceItemsTable } from './tables';

type EvidenceItemRow = Selectable<EvidenceItemsTable>;

/** Persists evidence statements through the authenticated session ownership path. */
export class KyselyEvidenceItemRepository implements EvidenceItemRepository {
    private readonly database: EvidenceDatabaseExecutor;

    public constructor(database: EvidenceDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Persists one evidence item for a visible session.
     *
     * @param sessionId Session identifier.
     * @param sourceId Source identifier.
     * @param statement Accepted evidence statement.
     * @param evidenceKind Evidence classification.
     * @returns The persisted evidence item.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible to the user.
     */
    public async create(
        sessionId: string,
        sourceId: string,
        statement: string,
        evidenceKind: EvidenceKind,
    ): Promise<EvidenceItem> {
        const session = await this.database
            .withSchema('turing_app')
            .selectFrom('sessions')
            .select('id')
            .where('id', '=', sessionId)
            .executeTakeFirst();
        if (session === undefined) {
            throw new EvidenceSessionNotFoundError();
        }

        const row = await this.database
            .withSchema('turing_app')
            .insertInto('evidence_items')
            .values({
                id: randomUUID(),
                session_id: sessionId,
                source_id: sourceId,
                statement,
                evidence_kind: evidenceKind,
                created_at: new Date(),
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        return mapEvidenceItem(row);
    }

    /**
     * Lists evidence items belonging to a visible session.
     *
     * @param sessionId Session identifier.
     * @returns Evidence items ordered by creation time.
     */
    public async listBySessionId(
        sessionId: string,
        evidenceKind?: EvidenceKind,
    ): Promise<ReadonlyArray<EvidenceItem>> {
        let query = this.database
            .withSchema('turing_app')
            .selectFrom('evidence_items')
            .selectAll()
            .where('session_id', '=', sessionId);
        if (evidenceKind !== undefined) {
            query = query.where('evidence_kind', '=', evidenceKind);
        }

        const rows = await query.orderBy('created_at', 'asc').orderBy('id', 'asc').execute();

        return rows.map(mapEvidenceItem);
    }
}

function mapEvidenceItem(row: EvidenceItemRow): EvidenceItem {
    return {
        createdAt: row.created_at,
        evidenceKind: row.evidence_kind,
        id: row.id,
        sessionId: row.session_id,
        sourceId: row.source_id,
        statement: row.statement,
    };
}
