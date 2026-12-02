import { NextResponse } from 'next/server';

import {
    InvalidInputError,
    TuringError,
    type FieldErrors,
    type TuringErrorKind,
} from '@/server/platform/errors';
import { logger } from '@/server/platform/logging';
import { getRequestContext } from '@/server/platform/request-context';

type HttpStatus = 400 | 401 | 403 | 404 | 409 | 422 | 500 | 503;

const statusByErrorKind: Readonly<Record<TuringErrorKind, HttpStatus>> = {
    internal_failure: 500,
    invalid_input: 422,
    malformed_request: 400,
    missing_resource: 404,
    state_conflict: 409,
    unauthenticated: 401,
    unauthorized: 403,
    temporarily_unavailable: 503,
};

export interface ErrorResponse {
    body: {
        error: {
            code: string;
            field_errors?: FieldErrors;
            message: string;
            request_id?: string;
        };
    };
    status: HttpStatus;
}

/**
 * Converts an expected or unexpected failure into the HTTP error contract.
 *
 * @param error Failure raised by application code or an external dependency.
 * @param requestId Optional identifier associated with the request.
 * @returns An HTTP status and safe response body.
 */
function mapError(error: unknown, requestId?: string): ErrorResponse {
    if (error instanceof TuringError) {
        return {
            status: statusByErrorKind[error.kind],
            body: {
                error: {
                    code: error.code,
                    ...(error instanceof InvalidInputError &&
                    Object.keys(error.fieldErrors).length > 0
                        ? { field_errors: error.fieldErrors }
                        : {}),
                    message: error.message,
                    ...(requestId === undefined ? {} : { request_id: requestId }),
                },
            },
        };
    }

    logger.error(
        'api_request_failed',
        'An unexpected API request failure occurred.',
        error,
        requestId === undefined ? {} : { request_id: requestId },
    );

    return {
        status: 500,
        body: {
            error: {
                code: 'internal_error',
                message: 'An unexpected error occurred.',
                ...(requestId === undefined ? {} : { request_id: requestId }),
            },
        },
    };
}

/**
 * Converts an application failure into a JSON API response.
 *
 * @param error Failure raised by application code or an external dependency.
 * @returns A JSON response containing the stable error body and HTTP status.
 */
export function createErrorResponse(error: unknown): Response {
    const requestId = getRequestContext()?.requestId;
    const response = mapError(error, requestId);
    const httpResponse = NextResponse.json(response.body, {
        status: response.status,
    });

    if (requestId !== undefined) {
        httpResponse.headers.set('x-request-id', requestId);
    }

    return httpResponse;
}
