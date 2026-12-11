import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { InvestorPosition } from '@/server/investors/domain/enums';
import type { Decision } from '@/server/sessions/domain/entities';
import { assertSessionReason } from '@/server/sessions/domain/lifecycle';
import type { DecisionRepository } from '@/server/sessions/domain/repositories';

import type { SessionsDatabaseExecutor } from './database';
import type { DecisionsTable } from './tables';

type DecisionRow = Selectable<DecisionsTable>;

/** Persists investor decisions attached to append-only session events. */
export class KyselyDecisionRepository implements DecisionRepository {
    public constructor(private readonly database: SessionsDatabaseExecutor) {}

    /**
     * Persists one decision when its event is visible.
     *
     * @param input Decision outcome, rationale, and event identifier.
     * @returns The persisted decision, or undefined when the event is hidden.
     */
    public async create(input: {
        outcome: InvestorPosition;
        rationale: string;
        sessionEventId: string;
    }): Promise<Decision | undefined> {
        assertSessionReason(input.outcome, 200);
        assertSessionReason(input.rationale);

        const event = await this.database
            .withSchema('turing_app')
            .selectFrom('session_events')
            .select('id')
            .where('id', '=', input.sessionEventId)
            .executeTakeFirst();
        if (event === undefined) {
            return undefined;
        }

        const row = await this.database
            .withSchema('turing_app')
            .insertInto('decisions')
            .values({
                created_at: new Date(),
                id: randomUUID(),
                outcome: input.outcome,
                rationale: input.rationale,
                session_event_id: input.sessionEventId,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        return mapDecision(row);
    }

    /**
     * Lists decisions for visible session events.
     *
     * @param sessionEventIds Event identifiers to inspect.
     * @returns Decisions ordered by creation timestamp and identifier.
     */
    public async listBySessionEventIds(
        sessionEventIds: ReadonlyArray<string>,
    ): Promise<ReadonlyArray<Decision>> {
        if (sessionEventIds.length === 0) {
            return [];
        }

        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('decisions')
            .selectAll()
            .where('session_event_id', 'in', sessionEventIds)
            .orderBy('created_at', 'asc')
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapDecision);
    }
}

function mapDecision(row: DecisionRow): Decision {
    return {
        id: row.id,
        sessionEventId: row.session_event_id,
        outcome: row.outcome,
        rationale: row.rationale,
        createdAt: row.created_at,
    };
}
