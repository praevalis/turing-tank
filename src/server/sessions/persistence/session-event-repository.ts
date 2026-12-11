import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { SessionEvent } from '@/server/sessions/domain/entities';
import type { SessionEventActorType } from '@/server/sessions/domain/enums';
import { assertSessionEventContent } from '@/server/sessions/domain/lifecycle';
import type { SessionEventRepository } from '@/server/sessions/domain/repositories';

import type { SessionsDatabaseExecutor } from './database';
import type { SessionEventsTable } from './tables';

type SessionEventRow = Selectable<SessionEventsTable>;

/** Persists append-only events through the authenticated session ownership path. */
export class KyselySessionEventRepository implements SessionEventRepository {
    public constructor(private readonly database: SessionsDatabaseExecutor) {}

    /**
     * Persists one event for a visible session.
     *
     * @param input Event actor, session, and content.
     * @returns The persisted event, or undefined when the session is hidden.
     */
    public async create(input: {
        actorId: string;
        actorType: SessionEventActorType;
        content: string | null;
        sessionId: string;
    }): Promise<SessionEvent | undefined> {
        assertSessionEventContent(input.content);

        const session = await this.database
            .withSchema('turing_app')
            .selectFrom('sessions')
            .select('id')
            .where('id', '=', input.sessionId)
            .executeTakeFirst();
        if (session === undefined) {
            return undefined;
        }

        const row = await this.database
            .withSchema('turing_app')
            .insertInto('session_events')
            .values({
                actor_id: input.actorId,
                actor_type: input.actorType,
                created_at: new Date(),
                content: input.content,
                id: randomUUID(),
                session_id: input.sessionId,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        return mapSessionEvent(row);
    }

    /**
     * Lists visible session events in deterministic chronological order.
     *
     * @param sessionId Session identifier.
     * @returns Visible events ordered by creation timestamp and identifier.
     */
    public async listBySessionId(sessionId: string): Promise<ReadonlyArray<SessionEvent>> {
        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('session_events')
            .selectAll()
            .where('session_id', '=', sessionId)
            .orderBy('created_at', 'asc')
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapSessionEvent);
    }
}

function mapSessionEvent(row: SessionEventRow): SessionEvent {
    return {
        id: row.id,
        sessionId: row.session_id,
        actorId: row.actor_id,
        actorType: row.actor_type,
        content: row.content,
        createdAt: row.created_at,
    };
}
