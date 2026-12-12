import { InvalidInputError } from '@/server/platform/errors';
import { runWithRequestContext, type RequestContext } from '@/server/platform/request-context';

/**
 * Runs an API operation inside the platform request context.
 *
 * @typeParam Result Operation result type.
 * @param request Next.js request whose forwarded metadata should enter the context.
 * @param operation API operation that should observe the request context.
 * @returns The operation result.
 */
export function runApiRequest<Result>(request: Request, operation: () => Result): Result {
    const context: RequestContext = {};
    const requestId = request.headers.get('x-request-id');

    if (requestId !== null) {
        context.requestId = requestId;
    }

    return runWithRequestContext(context, operation);
}

/** Reads the idempotency key required by a state-changing API command. */
export function getIdempotencyKey(request: Request): string {
    const key = request.headers.get('idempotency-key')?.trim();
    if (key === undefined || key.length === 0 || key.length > 200) {
        throw new InvalidInputError({ idempotency_key: 'A valid idempotency key is required.' });
    }
    return key;
}
