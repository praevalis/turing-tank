import { TuringError } from '@/server/platform/errors';

export class SessionPanelSelectionInvalidError extends TuringError {
    public constructor() {
        super('session_panel_selection_invalid', 'The investor panel selection is invalid.', {
            kind: 'invalid_input',
        });
    }
}

export class SessionNotFoundError extends TuringError {
    public constructor() {
        super('session_not_found', 'The session could not be found.', {
            kind: 'missing_resource',
        });
    }
}

export class SessionPitchNotReadyError extends TuringError {
    public constructor() {
        super(
            'session_pitch_not_ready',
            'The pitch must be verified before the session can begin.',
            {
                kind: 'state_conflict',
            },
        );
    }
}

export class SessionStateConflictError extends TuringError {
    public constructor() {
        super('session_state_conflict', 'The session cannot change in its current state.', {
            kind: 'state_conflict',
        });
    }
}
