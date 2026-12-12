import type { InvestorPosition } from '@/server/investors/domain/enums';
import type { InvestorDefinitionRepository } from '@/server/investors/domain/repositories';
import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
} from '@/server/pitches/domain/repositories';

import type {
    Decision,
    PositionChange,
    Session,
    SessionEvent,
    SessionExecution,
    SessionInvestorDefinition,
} from './entities';
import type {
    SessionActiveTimerAction,
    SessionEventActorType,
    SessionExecutionCompletionReason,
    SessionExecutionRequestKind,
    SessionExecutionStatus,
} from './enums';

export interface SessionInvestorDefinitionRepository {
    /**
     * Pins selected investor revisions to one session.
     *
     * @param sessionId Session receiving the panel membership records.
     * @param investorDefinitionIds Investor definition identifiers to pin.
     * @returns The number of created membership records.
     */
    createMany(sessionId: string, investorDefinitionIds: ReadonlyArray<string>): Promise<number>;

    /** Reads the panel membership records for one owner-visible session. */
    listBySessionId(sessionId: string): Promise<ReadonlyArray<SessionInvestorDefinition>>;
}

export interface SessionRepository {
    /**
     * Creates an authenticated session in intake state.
     *
     * @param userId User owning the session.
     * @returns The new session.
     */
    create(userId: string, activeBudgetMs?: bigint): Promise<Session>;

    /**
     * Finds a session visible to the authenticated user.
     *
     * @param sessionId Session identifier.
     * @returns The session when it belongs to the current user.
     */
    findById(sessionId: string): Promise<Session | undefined>;

    /** Finds a session while holding its row lock for an application transaction. */
    findByIdForUpdate(sessionId: string): Promise<Session | undefined>;

    /**
     * Attaches a draft pitch while keeping the session in intake.
     *
     * @param sessionId Session identifier.
     * @param pitchId Draft pitch identifier.
     * @returns The intake session, or undefined when the session or pitch is not visible.
     */
    attachDraftPitch(sessionId: string, pitchId: string): Promise<Session | undefined>;

    /**
     * Moves an intake session with an attached pitch into founder review.
     *
     * @param sessionId Session identifier.
     * @returns The review session, or undefined when the session is not visible.
     */
    beginReview(sessionId: string): Promise<Session | undefined>;

    /**
     * Attaches a verified pitch and activates a review session.
     *
     * @param sessionId Session identifier.
     * @param pitchId Verified pitch identifier.
     * @returns The activated session, or undefined when the session or pitch is not visible.
     */
    activate(sessionId: string, pitchId: string): Promise<Session | undefined>;

    /**
     * Starts or pauses the active interaction timer using optimistic concurrency.
     *
     * @param sessionId Session identifier.
     * @param expectedRevision Revision read before the short commit.
     * @param action Timer action to apply.
     * @returns The updated session, or undefined when the revision is stale or the session is hidden.
     */
    updateActiveTimer(
        sessionId: string,
        expectedRevision: bigint,
        action: SessionActiveTimerAction,
    ): Promise<Session | undefined>;

    /** Advances the session revision after a validated state change. */
    advanceRevision(sessionId: string, expectedRevision: bigint): Promise<Session | undefined>;
}

export interface SessionEventRepository {
    /** Persists one append-only event for a visible session. */
    create(input: {
        actorId: string;
        actorType: SessionEventActorType;
        content: string | null;
        sessionId: string;
    }): Promise<SessionEvent | undefined>;

    /** Lists session events in deterministic chronological order. */
    listBySessionId(sessionId: string): Promise<ReadonlyArray<SessionEvent>>;
}

export interface PositionChangeRepository {
    /** Persists one position change attached to a visible session event. */
    create(input: {
        changeReason: string;
        newPosition: InvestorPosition;
        previousPosition: InvestorPosition;
        sessionEventId: string;
    }): Promise<PositionChange | undefined>;

    /** Lists position changes for the supplied session events. */
    listBySessionEventIds(
        sessionEventIds: ReadonlyArray<string>,
    ): Promise<ReadonlyArray<PositionChange>>;
}

export interface DecisionRepository {
    /** Persists one decision attached to a visible session event. */
    create(input: {
        outcome: InvestorPosition;
        rationale: string;
        sessionEventId: string;
    }): Promise<Decision | undefined>;

    /** Lists decisions for the supplied session events. */
    listBySessionEventIds(sessionEventIds: ReadonlyArray<string>): Promise<ReadonlyArray<Decision>>;
}

export interface SessionExecutionRepository {
    /** Creates an execution or returns the existing execution for a matching idempotency key. */
    createOrReuse(input: {
        idempotencyKey: string;
        requestDigest: string;
        requestKind: SessionExecutionRequestKind;
        sessionId: string;
    }): Promise<{ execution: SessionExecution; reused: boolean } | undefined>;

    /** Finds one execution visible to the authenticated user. */
    findById(executionId: string): Promise<SessionExecution | undefined>;

    /** Finds one execution while holding its row lock. */
    findByIdForUpdate(executionId: string): Promise<SessionExecution | undefined>;

    /** Lists executions for one visible session in creation order. */
    listBySessionId(sessionId: string): Promise<ReadonlyArray<SessionExecution>>;

    /** Updates execution status with optimistic concurrency. */
    updateStatus(input: {
        completionReason?: SessionExecutionCompletionReason | null;
        completedAt?: Date | null;
        errorCode?: string | null;
        expectedRevision: bigint;
        executionId: string;
        lastEventId?: string | null;
        startedAt?: Date | null;
        status: SessionExecutionStatus;
    }): Promise<SessionExecution | undefined>;
}

export interface SessionUnitOfWork {
    /**
     * Runs session work inside an authenticated transaction-scoped database context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: {
            investorDefinitions: InvestorDefinitionRepository;
            sessionInvestorDefinitions: SessionInvestorDefinitionRepository;
            sessions: SessionRepository;
        }) => Promise<Result>,
    ): Promise<Result>;
}

export interface SessionIntakeUnitOfWork {
    /**
     * Runs session and pitch intake work inside one authenticated transaction.
     *
     * @param userId Authenticated user identifier.
     * @param operation Asset, session, and pitch repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: {
            assets: AssetRepository;
            claims: ClaimRepository;
            pitches: PitchRepository;
            sessions: SessionRepository;
        }) => Promise<Result>,
    ): Promise<Result>;
}
