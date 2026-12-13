import { randomUUID } from 'node:crypto';

import { sql, type Selectable } from 'kysely';

import type { Session } from '@/server/sessions/domain/entities';
import type { SessionActiveTimerAction } from '@/server/sessions/domain/enums';
import {
    SessionPitchNotReadyError,
    SessionStateConflictError,
} from '@/server/sessions/domain/errors';
import {
    assertActiveTimerCanStart,
    assertSessionTransition,
} from '@/server/sessions/domain/lifecycle';
import type { SessionRepository } from '@/server/sessions/domain/repositories';

import type { SessionsDatabaseExecutor } from './database';
import type { SessionsTable } from './tables';

type SessionRow = Selectable<SessionsTable>;

/** Persists authenticated session lifecycle state and verified pitch attachment. */
export class KyselySessionRepository implements SessionRepository {
    private readonly database: SessionsDatabaseExecutor;

    public constructor(database: SessionsDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Creates an intake session without selecting a pitch.
     *
     * @param userId User owning the session.
     * @param activeBudgetMs Fixed active interaction budget for the session.
     * @returns The new intake session.
     */
    public async create(userId: string, activeBudgetMs = BigInt(600_000)): Promise<Session> {
        if (activeBudgetMs <= BigInt(0)) {
            throw new SessionStateConflictError();
        }

        const now = new Date();
        const row = await this.database
            .withSchema('turing_app')
            .insertInto('sessions')
            .values({
                id: randomUUID(),
                user_id: userId,
                active_duration_ms: '0',
                active_budget_ms: activeBudgetMs.toString(),
                active_timer_started_at: null,
                pitch_id: null,
                revision: '0',
                started_at: null,
                completed_at: null,
                status: 'intake',
                created_at: now,
                updated_at: now,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        return mapSession(row);
    }

    /**
     * Finds a session visible to the authenticated user.
     *
     * @param sessionId Session identifier.
     * @returns The session when it belongs to the current user.
     */
    public async findById(sessionId: string): Promise<Session | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('sessions')
            .selectAll()
            .where('id', '=', sessionId)
            .executeTakeFirst();

        return row === undefined ? undefined : mapSession(row);
    }

    /**
     * Finds and locks a session visible to the authenticated user.
     *
     * The lock is intended for short application-state commits and must not surround external
     * model or research work.
     *
     * @param sessionId Session identifier.
     * @returns The visible session, or undefined when it is inaccessible.
     */
    public async findByIdForUpdate(sessionId: string): Promise<Session | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('sessions')
            .selectAll()
            .where('id', '=', sessionId)
            .forUpdate()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSession(row);
    }

    /** Advances a visible session revision inside a short application commit. */
    public async advanceRevision(
        sessionId: string,
        expectedRevision: bigint,
    ): Promise<Session | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .updateTable('sessions')
            .set({
                revision: sql<string>`revision + 1`,
                updated_at: new Date(),
            })
            .where('id', '=', sessionId)
            .where('revision', '=', expectedRevision.toString())
            .returningAll()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSession(row);
    }

    /**
     * Attaches a draft visible pitch while keeping the session in intake.
     *
     * @param sessionId Session identifier.
     * @param pitchId Draft pitch identifier.
     * @returns The intake session, or undefined when the session or pitch is not visible.
     * @throws {SessionPitchNotReadyError} When the pitch is not a draft.
     */
    public async attachDraftPitch(
        sessionId: string,
        pitchId: string,
    ): Promise<Session | undefined> {
        const session = await this.findById(sessionId);
        if (session === undefined) {
            return undefined;
        }

        if (session.pitchId === pitchId) {
            return session;
        }
        if (session.pitchId !== null) {
            throw new SessionStateConflictError();
        }
        if (session.status !== 'intake') {
            throw new SessionStateConflictError();
        }

        const pitch = await this.database
            .withSchema('turing_app')
            .selectFrom('pitches')
            .select(['id', 'status'])
            .where('id', '=', pitchId)
            .executeTakeFirst();
        if (pitch === undefined) {
            return undefined;
        }
        if (pitch.status !== 'draft') {
            throw new SessionPitchNotReadyError();
        }

        const row = await this.database
            .withSchema('turing_app')
            .updateTable('sessions')
            .set({
                pitch_id: pitchId,
                revision: sql<string>`revision + 1`,
                updated_at: new Date(),
            })
            .where('id', '=', sessionId)
            .where('status', '=', 'intake')
            .where('revision', '=', session.revision.toString())
            .returningAll()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSession(row);
    }

    /**
     * Moves an intake session with an attached pitch into founder review.
     *
     * @param sessionId Session identifier.
     * @returns The review session, or undefined when the session is not visible.
     */
    public async beginReview(sessionId: string): Promise<Session | undefined> {
        const session = await this.findById(sessionId);
        if (session === undefined) {
            return undefined;
        }

        if (session.pitchId === null) {
            throw new SessionStateConflictError();
        }
        if (session.status === 'review') {
            return session;
        }

        assertSessionTransition(session.status, 'review');
        const row = await this.database
            .withSchema('turing_app')
            .updateTable('sessions')
            .set({
                revision: sql<string>`revision + 1`,
                status: 'review',
                updated_at: new Date(),
            })
            .where('id', '=', sessionId)
            .where('status', '=', 'intake')
            .where('revision', '=', session.revision.toString())
            .returningAll()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSession(row);
    }

    /**
     * Attaches a verified visible pitch and activates a review session.
     *
     * @param sessionId Session identifier.
     * @param pitchId Verified pitch identifier.
     * @returns The activated session, or undefined when the session or pitch is not visible.
     * @throws {SessionPitchNotReadyError} When the pitch is not verified.
     */
    public async activate(sessionId: string, pitchId: string): Promise<Session | undefined> {
        const session = await this.findById(sessionId);
        if (session === undefined) {
            return undefined;
        }

        if (session.status === 'active' && session.pitchId === pitchId) {
            return session;
        }
        if (session.status === 'active') {
            throw new SessionStateConflictError();
        }
        if (session.pitchId !== pitchId) {
            throw new SessionStateConflictError();
        }

        assertSessionTransition(session.status, 'active');

        const pitch = await this.database
            .withSchema('turing_app')
            .selectFrom('pitches')
            .select(['id', 'status'])
            .where('id', '=', pitchId)
            .executeTakeFirst();
        if (pitch === undefined) {
            return undefined;
        }
        if (pitch.status !== 'verified') {
            throw new SessionPitchNotReadyError();
        }

        const row = await this.database
            .withSchema('turing_app')
            .updateTable('sessions')
            .set({
                pitch_id: pitchId,
                revision: sql<string>`revision + 1`,
                started_at: new Date(),
                status: 'active',
                updated_at: new Date(),
            })
            .where('id', '=', sessionId)
            .where('status', '=', 'review')
            .where('revision', '=', session.revision.toString())
            .returningAll()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSession(row);
    }

    /**
     * Starts or pauses the active interaction timer inside a short locked commit.
     *
     * @param sessionId Session identifier.
     * @param expectedRevision Revision read before the commit.
     * @param action Timer action to apply.
     * @returns The updated or already-idempotent session, or undefined when stale or hidden.
     */
    public async updateActiveTimer(
        sessionId: string,
        expectedRevision: bigint,
        action: SessionActiveTimerAction,
    ): Promise<Session | undefined> {
        const session = await this.findByIdForUpdate(sessionId);
        if (session === undefined || session.revision !== expectedRevision) {
            return undefined;
        }

        if (session.status !== 'active') {
            throw new SessionStateConflictError();
        }

        if (action === 'start') {
            if (session.activeTimerStartedAt !== null) {
                return session;
            }

            assertActiveTimerCanStart(session);
            const row = await this.database
                .withSchema('turing_app')
                .updateTable('sessions')
                .set({
                    active_timer_started_at: sql<Date>`clock_timestamp()`,
                    revision: sql<string>`revision + 1`,
                    updated_at: sql<Date>`clock_timestamp()`,
                })
                .where('id', '=', sessionId)
                .where('revision', '=', expectedRevision.toString())
                .returningAll()
                .executeTakeFirst();

            return row === undefined ? undefined : mapSession(row);
        }

        if (session.activeTimerStartedAt === null) {
            return session;
        }

        const row = await this.database
            .withSchema('turing_app')
            .updateTable('sessions')
            .set({
                active_duration_ms: sql<string>`LEAST(
                    active_duration_ms
                    + FLOOR(EXTRACT(EPOCH FROM (clock_timestamp() - active_timer_started_at)) * 1000)::bigint,
                    active_budget_ms
                )`,
                active_timer_started_at: null,
                revision: sql<string>`revision + 1`,
                updated_at: sql<Date>`clock_timestamp()`,
            })
            .where('id', '=', sessionId)
            .where('revision', '=', expectedRevision.toString())
            .returningAll()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSession(row);
    }

    /** Reads the capped active duration using PostgreSQL time without pausing the timer. */
    public async readActiveDuration(sessionId: string): Promise<bigint | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('sessions')
            .select(
                sql<string>`LEAST(
                    active_duration_ms
                    + CASE
                        WHEN active_timer_started_at IS NULL THEN 0
                        ELSE FLOOR(EXTRACT(EPOCH FROM (clock_timestamp() - active_timer_started_at)) * 1000)::bigint
                      END,
                    active_budget_ms
                )`.as('effective_active_duration_ms'),
            )
            .where('id', '=', sessionId)
            .executeTakeFirst();

        return row === undefined ? undefined : BigInt(row.effective_active_duration_ms);
    }
}

function mapSession(row: SessionRow): Session {
    return {
        id: row.id,
        userId: row.user_id,
        pitchId: row.pitch_id,
        activeDurationMs: BigInt(row.active_duration_ms),
        activeBudgetMs: BigInt(row.active_budget_ms),
        activeTimerStartedAt: row.active_timer_started_at,
        revision: BigInt(row.revision),
        status: row.status,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
