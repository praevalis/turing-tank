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

export class SessionEventInvalidError extends TuringError {
    public constructor() {
        super('session_event_invalid', 'The session event is invalid.', {
            kind: 'invalid_input',
        });
    }
}

export class SessionExecutionConflictError extends TuringError {
    public constructor() {
        super('session_execution_conflict', 'The session execution is out of date.', {
            kind: 'state_conflict',
        });
    }
}

export class SessionIdempotencyConflictError extends TuringError {
    public constructor() {
        super(
            'session_idempotency_conflict',
            'The idempotency key was already used for different input.',
            { kind: 'state_conflict' },
        );
    }
}

export class SessionTimeBudgetExceededError extends TuringError {
    public constructor() {
        super('session_time_budget_exceeded', 'The session interaction budget is exhausted.', {
            kind: 'state_conflict',
        });
    }
}

export class SessionExecutionNotFoundError extends TuringError {
    public constructor() {
        super('session_execution_not_found', 'The session execution could not be found.', {
            kind: 'missing_resource',
        });
    }
}

export class SessionExecutionActiveError extends TuringError {
    public constructor() {
        super('session_execution_active', 'Another session command is already running.', {
            kind: 'state_conflict',
        });
    }
}
