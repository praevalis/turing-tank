import { randomUUID } from 'node:crypto';

import { sql, type Selectable } from 'kysely';

import type { SessionExecution } from '@/server/sessions/domain/entities';
import type {
    SessionExecutionCompletionReason,
    SessionExecutionRequestKind,
    SessionExecutionStatus,
} from '@/server/sessions/domain/enums';
import {
    SessionIdempotencyConflictError,
    SessionStateConflictError,
} from '@/server/sessions/domain/errors';
import type { SessionExecutionRepository } from '@/server/sessions/domain/repositories';

import type { SessionsDatabaseExecutor } from './database';
import type { SessionExecutionsTable } from './tables';

type SessionExecutionRow = Selectable<SessionExecutionsTable>;

/** Persists recoverable live-interaction commands and their application status. */
export class KyselySessionExecutionRepository implements SessionExecutionRepository {
    public constructor(private readonly database: SessionsDatabaseExecutor) {}

    /**
     * Creates or reuses one execution for a session-scoped idempotency key.
     *
     * @param input Request identity and digest used for idempotent creation.
     * @returns The execution and whether it was reused, or undefined when hidden.
     * @throws {SessionIdempotencyConflictError} When the key has a different digest.
     */
    public async createOrReuse(input: {
        idempotencyKey: string;
        requestDigest: string;
        requestKind: SessionExecutionRequestKind;
        sessionId: string;
    }): Promise<{ execution: SessionExecution; reused: boolean } | undefined> {
        if (input.idempotencyKey.trim().length === 0 || input.requestDigest.trim().length === 0) {
            throw new SessionStateConflictError();
        }

        const session = await this.database
            .withSchema('turing_app')
            .selectFrom('sessions')
            .select('id')
            .where('id', '=', input.sessionId)
            .executeTakeFirst();
        if (session === undefined) {
            return undefined;
        }

        const id = randomUUID();
        await this.database
            .withSchema('turing_app')
            .insertInto('session_executions')
            .values({
                claim_expires_at: null,
                claim_token: null,
                id,
                revision: '0',
                request_kind: input.requestKind,
                request_digest: input.requestDigest,
                session_id: input.sessionId,
                last_event_id: null,
                idempotency_key: input.idempotencyKey,
                completion_reason: null,
                status: 'queued',
                error_code: null,
                started_at: null,
                completed_at: null,
                created_at: new Date(),
                updated_at: new Date(),
            })
            .onConflict((conflict) =>
                conflict.columns(['session_id', 'idempotency_key']).doNothing(),
            )
            .execute();

        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('session_executions')
            .selectAll()
            .where('session_id', '=', input.sessionId)
            .where('idempotency_key', '=', input.idempotencyKey)
            .executeTakeFirst();
        if (row === undefined) {
            return undefined;
        }
        if (row.request_digest !== input.requestDigest) {
            throw new SessionIdempotencyConflictError();
        }

        return {
            execution: mapSessionExecution(row),
            reused: row.id !== id,
        };
    }

    /**
     * Finds one execution visible to the authenticated user.
     *
     * @param executionId Execution identifier.
     * @returns The execution, or undefined when it is hidden.
     */
    public async findById(executionId: string): Promise<SessionExecution | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('session_executions')
            .selectAll()
            .where('id', '=', executionId)
            .executeTakeFirst();

        return row === undefined ? undefined : mapSessionExecution(row);
    }

    /** Finds an execution while holding its row lock for a short application commit. */
    public async findByIdForUpdate(executionId: string): Promise<SessionExecution | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .selectFrom('session_executions')
            .selectAll()
            .where('id', '=', executionId)
            .forUpdate()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSessionExecution(row);
    }

    /** Lists executions for one visible session in creation order. */
    public async listBySessionId(sessionId: string): Promise<ReadonlyArray<SessionExecution>> {
        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('session_executions')
            .selectAll()
            .where('session_id', '=', sessionId)
            .orderBy('created_at', 'asc')
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapSessionExecution);
    }

    /** Claims an execution for a bounded graph worker lease. */
    public async claim(input: {
        claimToken: string;
        executionId: string;
        expectedRevision: bigint;
        leaseSeconds: number;
        status: 'awaiting_input' | 'paused' | 'queued' | 'running';
    }): Promise<SessionExecution | undefined> {
        const row = await this.database
            .withSchema('turing_app')
            .updateTable('session_executions')
            .set({
                claim_expires_at: sql<Date>`clock_timestamp() + ${input.leaseSeconds} * interval '1 second'`,
                claim_token: input.claimToken,
                revision: sql<string>`revision + 1`,
                status: 'running',
                updated_at: sql<Date>`clock_timestamp()`,
                ...(input.status === 'queued' ? { started_at: sql<Date>`clock_timestamp()` } : {}),
            })
            .where('id', '=', input.executionId)
            .where('revision', '=', input.expectedRevision.toString())
            .where('status', '=', input.status)
            .where((expression) =>
                expression.or([
                    expression('status', '!=', 'running'),
                    expression('claim_expires_at', 'is', null),
                    expression('claim_expires_at', '<=', sql<Date>`clock_timestamp()`),
                ]),
            )
            .returningAll()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSessionExecution(row);
    }

    /** Renews a claim without changing the optimistic execution revision. */
    public async renewClaim(input: {
        claimToken: string;
        executionId: string;
        leaseSeconds: number;
    }): Promise<boolean> {
        const result = await this.database
            .withSchema('turing_app')
            .updateTable('session_executions')
            .set({
                claim_expires_at: sql<Date>`clock_timestamp() + ${input.leaseSeconds} * interval '1 second'`,
                updated_at: sql<Date>`clock_timestamp()`,
            })
            .where('id', '=', input.executionId)
            .where('status', '=', 'running')
            .where('claim_token', '=', input.claimToken)
            .executeTakeFirst();

        return Number(result.numUpdatedRows) === 1;
    }

    /**
     * Updates an execution only when its expected revision is current.
     *
     * @param input Status update and optimistic-concurrency revision.
     * @returns The updated execution, or undefined when hidden or stale.
     */
    public async updateStatus(input: {
        completionReason?: SessionExecutionCompletionReason | null;
        claimToken?: string;
        completedAt?: Date | null;
        errorCode?: string | null;
        expectedRevision: bigint;
        executionId: string;
        lastEventId?: string | null;
        startedAt?: Date | null;
        status: SessionExecutionStatus;
    }): Promise<SessionExecution | undefined> {
        const values = {
            ...(input.status === 'running' ? {} : { claim_expires_at: null, claim_token: null }),
            revision: sql<string>`revision + 1`,
            status: input.status,
            updated_at: new Date(),
            ...(input.completedAt === undefined ? {} : { completed_at: input.completedAt }),
            ...(input.completionReason === undefined
                ? {}
                : { completion_reason: input.completionReason }),
            ...(input.errorCode === undefined ? {} : { error_code: input.errorCode }),
            ...(input.lastEventId === undefined ? {} : { last_event_id: input.lastEventId }),
            ...(input.startedAt === undefined ? {} : { started_at: input.startedAt }),
        };

        const row = await this.database
            .withSchema('turing_app')
            .updateTable('session_executions')
            .set(values)
            .where('id', '=', input.executionId)
            .where('revision', '=', input.expectedRevision.toString())
            .$if(input.claimToken !== undefined, (query) =>
                query.where('claim_token', '=', input.claimToken as string),
            )
            .returningAll()
            .executeTakeFirst();

        return row === undefined ? undefined : mapSessionExecution(row);
    }
}

function mapSessionExecution(row: SessionExecutionRow): SessionExecution {
    return {
        claimExpiresAt: row.claim_expires_at,
        claimToken: row.claim_token,
        id: row.id,
        revision: BigInt(row.revision),
        requestKind: row.request_kind,
        requestDigest: row.request_digest,
        idempotencyKey: row.idempotency_key,
        sessionId: row.session_id,
        lastEventId: row.last_event_id,
        completionReason: row.completion_reason,
        status: row.status,
        errorCode: row.error_code,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
