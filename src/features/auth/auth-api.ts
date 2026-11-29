import { ApiClientError, isRecord, requestJson } from '@/lib/api-client';

import type { AuthenticatedUser, SignInFormValues, SignUpFormValues } from './types';

/**
 * Authenticates password credentials through the sign-in endpoint.
 *
 * @param values Validated sign-in form values.
 * @returns The authenticated user.
 * @throws {ApiClientError} When the API rejects the credentials or response.
 */
export async function signIn(values: SignInFormValues): Promise<AuthenticatedUser> {
    return requestJson(
        '/api/auth/sign-in',
        {
            body: JSON.stringify(values),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        },
        readAuthenticatedUserResponse,
    );
}

/**
 * Registers a password identity through the sign-up endpoint.
 *
 * @param values Validated sign-up form values.
 * @returns The authenticated user created by the endpoint.
 * @throws {ApiClientError} When the API rejects the registration or response.
 */
export async function signUp(values: SignUpFormValues): Promise<AuthenticatedUser> {
    return requestJson(
        '/api/auth/sign-up',
        {
            body: JSON.stringify(values),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        },
        readAuthenticatedUserResponse,
    );
}

/**
 * Revokes the browser's current session through the sign-out endpoint.
 *
 * @returns Nothing when the session has been revoked and its cookie cleared.
 * @throws {ApiClientError} When the sign-out request cannot be completed.
 */
export async function signOut(): Promise<void> {
    await requestJson('/api/auth/sign-out', { method: 'POST' }, () => undefined);
}

/**
 * Resolves the browser's current authenticated user from the session endpoint.
 *
 * @returns The authenticated user or null when no valid session exists.
 * @throws {ApiClientError} When the session response is unavailable or malformed.
 */
export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
    try {
        return await requestJson(
            '/api/auth/session',
            {
                cache: 'no-store',
                method: 'GET',
            },
            readAuthenticatedUserResponse,
        );
    } catch (error: unknown) {
        if (error instanceof ApiClientError && error.status === 401) {
            return null;
        }

        throw error;
    }
}

/**
 * Validates the common `{ data: { user } }` response shape.
 *
 * @param payload Untrusted response payload.
 * @returns The validated authenticated user.
 * @throws {ApiClientError} When the response does not contain a user.
 */
function readAuthenticatedUserResponse(payload: unknown): AuthenticatedUser {
    if (!isRecord(payload) || !isRecord(payload.data) || !isAuthenticatedUser(payload.data.user)) {
        throw new ApiClientError(
            'invalid_response',
            200,
            'The authentication response was invalid.',
        );
    }

    return payload.data.user;
}

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.email === 'string' &&
        typeof value.displayName === 'string'
    );
}
