import type { Session } from './entities';
import type { SessionStatus } from './enums';
import { SessionStateConflictError } from './errors';

/**
 * Ensures a session can receive its first draft pitch.
 *
 * @param session Session to validate.
 * @throws {SessionStateConflictError} When the session already has a pitch or is not in intake.
 */
export function assertNewDraftSession(session: Session): void {
    if (session.status !== 'intake' || session.pitchId !== null) {
        throw new SessionStateConflictError();
    }
}

/**
 * Ensures an intake session has an attached draft pitch.
 *
 * @param session Session to validate.
 * @throws {SessionStateConflictError} When the session is not an intake session with a pitch.
 */
export function assertDraftSession(
    session: Session,
): asserts session is Session & { pitchId: string } {
    if (session.status !== 'intake' || session.pitchId === null) {
        throw new SessionStateConflictError();
    }
}

/**
 * Ensures a session can submit its attached pitch for founder review.
 *
 * @param session Session to validate.
 * @throws {SessionStateConflictError} When the session is not in intake or review with a pitch.
 */
export function assertSessionCanSubmit(
    session: Session,
): asserts session is Session & { pitchId: string } {
    if ((session.status !== 'intake' && session.status !== 'review') || session.pitchId === null) {
        throw new SessionStateConflictError();
    }
}

/**
 * Checks whether a session can move to a requested state.
 *
 * @param current Current session state.
 * @param next Requested session state.
 * @throws {SessionStateConflictError} When the transition is not allowed.
 */
export function assertSessionTransition(current: SessionStatus, next: SessionStatus): void {
    if (current === next && current === 'active') {
        return;
    }

    if (current === 'intake' && next === 'review') {
        return;
    }

    if (current === 'review' && next === 'active') {
        return;
    }

    throw new SessionStateConflictError();
}
