import { TuringError } from './turing-error';

export type FieldErrors = Readonly<Record<string, string>>;

export class MalformedRequestError extends TuringError {
    public constructor() {
        super('malformed_request', 'The request body is malformed.', {
            kind: 'malformed_request',
        });
    }
}

export class InvalidInputError extends TuringError {
    public readonly fieldErrors: FieldErrors;

    public constructor(fieldErrors: FieldErrors) {
        super('invalid_input', 'One or more fields are invalid.', {
            kind: 'invalid_input',
        });
        this.fieldErrors = fieldErrors;
    }
}
