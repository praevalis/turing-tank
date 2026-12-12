import { TuringError } from '@/server/platform/errors';

/** Indicates that a session graph command lacks the input required to execute. */
export class SessionGraphInputError extends TuringError {
    public constructor() {
        super('session_graph_input_invalid', 'The session graph input is invalid.', {
            kind: 'invalid_input',
        });
    }
}

/** Indicates that a graph result no longer matches the application revision that started it. */
export class SessionGraphResultStaleError extends TuringError {
    public constructor() {
        super('session_graph_result_stale', 'The session changed while the command was running.', {
            kind: 'state_conflict',
        });
    }
}

/** Indicates that a founder response does not target the presented investor turn. */
export class SessionTurnConflictError extends TuringError {
    public constructor() {
        super('session_turn_conflict', 'The response does not target the current investor turn.', {
            kind: 'state_conflict',
        });
    }
}
