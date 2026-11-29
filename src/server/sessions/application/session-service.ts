import type { Session } from '@/server/sessions/domain/entities';
import type { SessionUnitOfWork } from '@/server/sessions/domain/repositories';

/** Coordinates authenticated session bootstrap and pitch attachment. */
export class SessionService {
    public constructor(private readonly unitOfWork: SessionUnitOfWork) {}

    /**
     * Starts an intake session before a pitch has been selected.
     *
     * @param userId Authenticated user identifier.
     * @returns The new intake session.
     */
    public start(userId: string): Promise<Session> {
        return this.unitOfWork.run(userId, ({ sessions }) => sessions.create(userId));
    }

    /**
     * Retrieves a session visible to the authenticated user.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @returns The session, or undefined when it is not visible.
     */
    public get(userId: string, sessionId: string): Promise<Session | undefined> {
        return this.unitOfWork.run(userId, ({ sessions }) => sessions.findById(sessionId));
    }

    /**
     * Attaches a verified pitch and moves an intake session into active questioning.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @param pitchId Verified pitch identifier.
     * @returns The active session, or undefined when the session or pitch is not visible.
     */
    public async attachPitch(
        userId: string,
        sessionId: string,
        pitchId: string,
    ): Promise<Session | undefined> {
        const session = await this.unitOfWork.run(userId, ({ sessions }) =>
            sessions.attachVerifiedPitch(sessionId, pitchId),
        );
        if (session === undefined) {
            return undefined;
        }

        return session;
    }
}
