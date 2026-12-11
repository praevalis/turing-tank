import type { Session } from './entities';
import type { SessionStatus } from './enums';
import {
    SessionEventInvalidError,
    SessionStateConflictError,
    SessionTimeBudgetExceededError,
} from './errors';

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

/**
 * Ensures that an active timer can be started for a session.
 *
 * @param session Session whose timer would start.
 * @throws {SessionStateConflictError} When the session is not active.
 * @throws {SessionTimeBudgetExceededError} When the fixed budget is exhausted.
 */
export function assertActiveTimerCanStart(session: Session): void {
    if (session.status !== 'active') {
        throw new SessionStateConflictError();
    }
    if (session.activeDurationMs >= session.activeBudgetMs) {
        throw new SessionTimeBudgetExceededError();
    }
}

/**
 * Calculates capped active time at a timestamp without mutating the session.
 *
 * @param session Session active-time snapshot.
 * @param now Timestamp at which the snapshot is evaluated.
 * @returns Consumed active time capped at the session budget.
 */
export function calculateActiveDuration(session: Session, now: Date): bigint {
    if (session.activeTimerStartedAt === null) {
        return session.activeDurationMs;
    }

    const elapsedMilliseconds = BigInt(
        Math.max(0, now.getTime() - session.activeTimerStartedAt.getTime()),
    );
    const calculatedDuration = session.activeDurationMs + elapsedMilliseconds;
    return calculatedDuration > session.activeBudgetMs
        ? session.activeBudgetMs
        : calculatedDuration;
}

/**
 * Validates the bounded content carried by a session event.
 *
 * @param content Optional event content.
 * @throws {SessionEventInvalidError} When supplied content is empty or too long.
 */
export function assertSessionEventContent(content: string | null): void {
    if (content !== null && (content.trim().length === 0 || content.trim().length > 10_000)) {
        throw new SessionEventInvalidError();
    }
}

/**
 * Validates a dependent position or decision explanation.
 *
 * @param text Text to validate.
 * @param maxLength Maximum permitted length.
 * @throws {SessionEventInvalidError} When the text is empty or too long.
 */
export function assertSessionReason(text: string, maxLength = 4_000): void {
    if (text.trim().length === 0 || text.trim().length > maxLength) {
        throw new SessionEventInvalidError();
    }
}
