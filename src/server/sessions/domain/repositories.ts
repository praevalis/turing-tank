import type { Session } from './entities';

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
     * Attaches a verified pitch and activates an intake session.
     *
     * @param sessionId Session identifier.
     * @param pitchId Verified pitch identifier.
     * @returns The activated session, or undefined when the session or pitch is not visible.
     */
    attachVerifiedPitch(sessionId: string, pitchId: string): Promise<Session | undefined>;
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
        operation: (repositories: { sessions: SessionRepository }) => Promise<Result>,
    ): Promise<Result>;
}
