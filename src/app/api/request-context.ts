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
