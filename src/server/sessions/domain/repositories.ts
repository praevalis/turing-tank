import type { InvestorDefinitionRepository } from '@/server/investors/domain/repositories';
import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
} from '@/server/pitches/domain/repositories';

import type { Session, SessionInvestorDefinition } from './entities';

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
    create(userId: string): Promise<Session>;

    /**
     * Finds a session visible to the authenticated user.
     *
     * @param sessionId Session identifier.
     * @returns The session when it belongs to the current user.
     */
    findById(sessionId: string): Promise<Session | undefined>;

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
