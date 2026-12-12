import { TuringError } from '@/server/platform/errors';

/** Indicates that a session graph command lacks the input required to execute. */
export class SessionGraphInputError extends TuringError {
    public constructor() {
        super('session_graph_input_invalid', 'The session graph input is invalid.', {
            kind: 'invalid_input',
        });
    }
}
