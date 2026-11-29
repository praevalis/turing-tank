interface ApiErrorDetails {
    code: string;
    fieldErrors: ApiFieldErrors;
    message: string;
}

export type ApiFieldErrors = Readonly<Record<string, string>>;

/**
 * Represents a normalized error returned by an application API request.
 */
export class ApiClientError extends Error {
    public constructor(
        public readonly code: string,
        public readonly status: number,
        message: string,
        public readonly fieldErrors: ApiFieldErrors = {},
    ) {
        super(message);
        this.name = 'ApiClientError';
    }
}

/**
 * Sends a same-origin JSON request and validates its response at the caller's boundary.
 *
 * @param path Same-origin API path.
 * @param init Request options for the endpoint.
 * @param decode Response decoder for the endpoint's payload.
 * @returns The decoded response value.
 * @throws {ApiClientError} When the response is not successful or cannot be decoded.
 */
export async function requestJson<Result>(
    path: string,
    init: RequestInit,
    decode: (payload: unknown) => Result,
): Promise<Result> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');

    const response = await fetch(path, {
        ...init,
        credentials: 'same-origin',
        headers,
    });
    const payload = await readResponsePayload(response);

    if (!response.ok) {
        const error = readApiError(payload, response.status);
        throw new ApiClientError(error.code, response.status, error.message, error.fieldErrors);
    }

    try {
        return decode(payload);
    } catch (error: unknown) {
        if (error instanceof ApiClientError) {
            throw error;
        }

        throw new ApiClientError('invalid_response', 200, 'The API response was invalid.');
    }
}

/**
 * Narrows an unknown value to a non-null object record.
 *
 * @param value Untrusted value from an API response.
 * @returns True when the value can be inspected as a record.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

async function readResponsePayload(response: Response): Promise<unknown> {
    try {
        return await response.json();
    } catch {
        return undefined;
    }
}

function readApiError(payload: unknown, status: number): ApiErrorDetails {
    if (!isRecord(payload) || !isRecord(payload.error)) {
        return getFallbackApiError(status);
    }

    const code = payload.error.code;
    const message = payload.error.message;
    if (typeof code !== 'string' || typeof message !== 'string') {
        return getFallbackApiError(status);
    }

    return {
        code,
        fieldErrors: readFieldErrors(payload.error.field_errors),
        message,
    };
}

function getFallbackApiError(status: number): ApiErrorDetails {
    return status === 401
        ? {
              code: 'session_invalid',
              fieldErrors: {},
              message: 'The session is invalid or has expired.',
          }
        : {
              code: 'request_failed',
              fieldErrors: {},
              message: 'The request could not be completed.',
          };
}

function readFieldErrors(value: unknown): ApiFieldErrors {
    if (!isRecord(value)) {
        return {};
    }

    const fieldErrors: Record<string, string> = {};
    for (const [field, message] of Object.entries(value)) {
        if (typeof message === 'string' && message.length > 0) {
            fieldErrors[field] = message;
        }
    }

    return fieldErrors;
}
