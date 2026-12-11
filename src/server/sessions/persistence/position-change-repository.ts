import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { InvestorPosition } from '@/server/investors/domain/enums';
import type { PositionChange } from '@/server/sessions/domain/entities';
import { assertSessionReason } from '@/server/sessions/domain/lifecycle';
import type { PositionChangeRepository } from '@/server/sessions/domain/repositories';

import type { SessionsDatabaseExecutor } from './database';
import type { PositionChangesTable } from './tables';

type PositionChangeRow = Selectable<PositionChangesTable>;

/** Persists investor position changes attached to append-only session events. */
export class KyselyPositionChangeRepository implements PositionChangeRepository {
    public constructor(private readonly database: SessionsDatabaseExecutor) {}

    /**
     * Persists one position change when its event is visible.
     *
     * @param input Position transition and its event identifier.
     * @returns The persisted change, or undefined when the event is hidden.
     */
    public async create(input: {
        changeReason: string;
        newPosition: InvestorPosition;
        previousPosition: InvestorPosition;
        sessionEventId: string;
    }): Promise<PositionChange | undefined> {
        assertSessionReason(input.previousPosition, 200);
        assertSessionReason(input.newPosition, 200);
        assertSessionReason(input.changeReason);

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
            .insertInto('position_changes')
            .values({
                change_reason: input.changeReason,
                created_at: new Date(),
                id: randomUUID(),
                new_position: input.newPosition,
                previous_position: input.previousPosition,
                session_event_id: input.sessionEventId,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        return mapPositionChange(row);
    }

    /**
     * Lists position changes for visible session events.
     *
     * @param sessionEventIds Event identifiers to inspect.
     * @returns Position changes ordered by creation timestamp and identifier.
     */
    public async listBySessionEventIds(
        sessionEventIds: ReadonlyArray<string>,
    ): Promise<ReadonlyArray<PositionChange>> {
        if (sessionEventIds.length === 0) {
            return [];
        }

        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('position_changes')
            .selectAll()
            .where('session_event_id', 'in', sessionEventIds)
            .orderBy('created_at', 'asc')
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapPositionChange);
    }
}

function mapPositionChange(row: PositionChangeRow): PositionChange {
    return {
        id: row.id,
        sessionEventId: row.session_event_id,
        previousPosition: row.previous_position,
        newPosition: row.new_position,
        changeReason: row.change_reason,
        createdAt: row.created_at,
    };
}
