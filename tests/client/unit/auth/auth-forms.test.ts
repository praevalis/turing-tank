import { afterEach, describe, expect, it, vi } from 'vitest';

import { getCurrentUser, signOut } from '@/features/auth/auth-api';
import { getSignInBlockError, getSignInServerErrors } from '@/features/auth/components/SignInForm';
import { getSignUpServerErrors } from '@/features/auth/components/SignUpForm';
import { hasFieldErrors, validateSignIn, validateSignUp } from '@/features/auth/validation';
import { ApiClientError } from '@/lib/api-client';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('authentication form validation', () => {
    it('requires a valid email and a password for sign-in', () => {
        const errors = validateSignIn({ email: ' ', password: '' });

        expect(errors).toEqual({
            email: 'Enter your email address.',
            password: 'Enter your password.',
        });
        expect(hasFieldErrors(errors)).toBe(true);
    });

    it('accepts valid sign-in fields without requiring an API request', () => {
        const errors = validateSignIn({
            email: 'maya@example.com',
            password: 'a sufficiently long password',
        });

        expect(errors).toEqual({});
        expect(hasFieldErrors(errors)).toBe(false);
    });

    it('validates the sign-up name, email, and password requirements', () => {
        const errors = validateSignUp({
            displayName: ' ',
            email: 'not-an-email',
            password: 'short',
        });

        expect(errors).toEqual({
            displayName: 'Enter your name.',
            email: 'Enter a valid email address.',
            password: 'Use at least 12 characters.',
        });
    });
});

describe('authentication backend error mapping', () => {
    it('keeps credential failures at form level', () => {
        const errors = getSignInServerErrors(
            new ApiClientError(
                'credential_authentication_failed',
                401,
                'The email or password is incorrect.',
            ),
        );

        expect(errors).toEqual({});
        expect(
            getSignInBlockError(
                new ApiClientError(
                    'credential_authentication_failed',
                    401,
                    'The email or password is incorrect.',
                ),
                errors,
            ),
        ).toBe('The email or password is incorrect.');
    });

    it('places duplicate-email failures beside the sign-up email field', () => {
        const errors = getSignUpServerErrors(
            new ApiClientError(
                'user_email_already_registered',
                409,
                'An account with this email already exists.',
            ),
        );

        expect(errors).toEqual({
            email: 'An account with this email already exists. Sign in to continue.',
        });
    });

    it('places backend validation failures only beside the returned sign-up fields', () => {
        const errors = getSignUpServerErrors(
            new ApiClientError('invalid_input', 422, 'One or more fields are invalid.', {
                email: 'Enter a valid email address.',
                password: 'Use at least 12 characters.',
            }),
        );

        expect(errors).toEqual({
            email: 'Enter a valid email address.',
            password: 'Use at least 12 characters.',
        });
    });
});

describe('authentication session API', () => {
    it('returns the authenticated user from the current session', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(
                        JSON.stringify({
                            data: {
                                user: {
                                    displayName: 'Maya Chen',
                                    email: 'maya@example.com',
                                    id: 'user-1',
                                },
                            },
                        }),
                        { headers: { 'Content-Type': 'application/json' }, status: 200 },
                    ),
            ),
        );

        await expect(getCurrentUser()).resolves.toEqual({
            displayName: 'Maya Chen',
            email: 'maya@example.com',
            id: 'user-1',
        });
    });

    it('represents an unauthenticated session as null', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(null, { status: 401 })),
        );

        await expect(getCurrentUser()).resolves.toBeNull();
    });

    it('revokes the current browser session', async () => {
        const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
        vi.stubGlobal('fetch', fetchMock);

        await expect(signOut()).resolves.toBeUndefined();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/auth/sign-out',
            expect.objectContaining({
                credentials: 'same-origin',
                method: 'POST',
            }),
        );
    });
});
