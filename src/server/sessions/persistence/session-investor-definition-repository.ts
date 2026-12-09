import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { SessionInvestorDefinition } from '../domain/entities';
import type { SessionInvestorDefinitionRepository } from '../domain/repositories';

import type { SessionsDatabaseExecutor } from './database';
import type { SessionInvestorDefinitionsTable } from './tables';

type SessionInvestorDefinitionRow = Selectable<SessionInvestorDefinitionsTable>;

/** Persists immutable session panel membership records. */
export class KyselySessionInvestorDefinitionRepository implements SessionInvestorDefinitionRepository {
    public constructor(private readonly database: SessionsDatabaseExecutor) {}

    /**
     * Pins selected investor revisions to an owner-visible session.
     *
     * @param sessionId Session receiving the panel membership records.
     * @param investorDefinitionIds Investor definition identifiers to pin.
     * @returns The number of persisted membership records.
     */
    public async createMany(
        sessionId: string,
        investorDefinitionIds: ReadonlyArray<string>,
    ): Promise<number> {
        if (investorDefinitionIds.length === 0) {
            return 0;
        }

        await this.database
            .withSchema('turing_app')
            .insertInto('session_investor_definitions')
            .values(
                investorDefinitionIds.map((investorDefinitionId) => ({
                    created_at: new Date(),
                    id: randomUUID(),
                    investor_definition_id: investorDefinitionId,
                    session_id: sessionId,
                })),
            )
            .execute();

        return investorDefinitionIds.length;
    }

    /** Reads the panel membership records for an owner-visible session. */
    public async listBySessionId(
        sessionId: string,
    ): Promise<ReadonlyArray<SessionInvestorDefinition>> {
        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('session_investor_definitions')
            .selectAll()
            .where('session_id', '=', sessionId)
            .orderBy('created_at', 'asc')
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapSessionInvestorDefinition);
    }
}

function mapSessionInvestorDefinition(
    row: SessionInvestorDefinitionRow,
): SessionInvestorDefinition {
    return {
        createdAt: row.created_at,
        id: row.id,
        investorDefinitionId: row.investor_definition_id,
        sessionId: row.session_id,
    };
}
