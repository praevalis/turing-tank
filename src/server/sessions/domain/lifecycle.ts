import type { SessionStatus } from './enums';
import { SessionStateConflictError } from './errors';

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

    if (current === 'intake' && next === 'active') {
        return;
    }

    throw new SessionStateConflictError();
}
