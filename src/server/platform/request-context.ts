import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
    requestId?: string;
}

const requestContextStorage = new AsyncLocalStorage<RequestContext>();

/**
 * Runs an operation with request-scoped platform context.
 *
 * @typeParam Result Operation result type.
 * @param context Context values associated with the request.
 * @param operation Operation that needs access to the context.
 * @returns The operation result.
 */
export function runWithRequestContext<Result>(
    context: RequestContext,
    operation: () => Result,
): Result {
    return requestContextStorage.run(context, operation);
}

/**
 * Reads the request context for the current asynchronous execution scope.
 *
 * @returns The current request context, or undefined outside a request boundary.
 */
export function getRequestContext(): RequestContext | undefined {
    return requestContextStorage.getStore();
}
