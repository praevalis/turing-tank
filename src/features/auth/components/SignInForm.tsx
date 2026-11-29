'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';

import { BlockError } from '@/components/ui/BlockError';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/stores/auth-store';

import { signIn } from '../auth-api';
import type { AuthFormSubmissionState, SignInFieldErrors, SignInFormValues } from '../types';
import { hasFieldErrors, validateSignIn } from '../validation';

import { AuthFormPanel } from './AuthFormPanel';

export function getSignInServerErrors(error: unknown): SignInFieldErrors {
    if (error instanceof ApiClientError && error.code === 'invalid_input') {
        const fieldErrors: SignInFieldErrors = {};
        if (error.fieldErrors.email !== undefined) {
            fieldErrors.email = error.fieldErrors.email;
        }
        if (error.fieldErrors.password !== undefined) {
            fieldErrors.password = error.fieldErrors.password;
        }

        if (Object.keys(fieldErrors).length > 0) {
            return fieldErrors;
        }
    }

    return {};
}

export function getSignInBlockError(
    error: unknown,
    fieldErrors: SignInFieldErrors,
): string | undefined {
    if (Object.keys(fieldErrors).length > 0) {
        return undefined;
    }

    if (error instanceof ApiClientError && error.code === 'credential_authentication_failed') {
        return error.message;
    }

    return 'We could not sign you in. Try again.';
}

interface SignInFormProps {
    initialEmail?: string;
}

export function SignInForm({ initialEmail = '' }: SignInFormProps) {
    const router = useRouter();
    const { refresh } = useAuth();
    const [values, setValues] = useState<SignInFormValues>({ email: initialEmail, password: '' });
    const [submission, setSubmission] = useState<AuthFormSubmissionState<SignInFieldErrors>>({
        status: 'idle',
    });
    const errors = submission.status === 'error' ? submission.errors : {};
    const blockError = submission.status === 'error' ? submission.message : undefined;
    const isSubmitting = submission.status === 'submitting';

    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const { name: field, value } = event.currentTarget;
        if (field !== 'email' && field !== 'password') {
            return;
        }

        setValues((current) => ({ ...current, [field]: value }));
        if (submission.status === 'error') {
            setSubmission({ status: 'idle' });
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const validationErrors = validateSignIn(values);
        if (hasFieldErrors(validationErrors)) {
            setSubmission({ errors: validationErrors, status: 'error' });
            return;
        }

        setSubmission({ status: 'submitting' });
        try {
            await signIn({
                email: values.email.trim(),
                password: values.password,
            });
            await refresh();
            router.push('/');
        } catch (error: unknown) {
            const serverErrors = getSignInServerErrors(error);
            setSubmission({
                errors: serverErrors,
                message: getSignInBlockError(error, serverErrors),
                status: 'error',
            });
        }
    }

    return (
        <AuthFormPanel
            description="Pick up where your last rehearsal left off."
            headingId="sign-in-form-title"
            title="Sign in"
        >
            <form
                aria-busy={isSubmitting}
                aria-label="Sign in form"
                className="grid gap-9"
                onSubmit={handleSubmit}
            >
                {blockError !== undefined && <BlockError>{blockError}</BlockError>}
                <div className="grid gap-4">
                    <FormField
                        autoComplete="email"
                        disabled={isSubmitting}
                        error={errors.email}
                        id="sign-in-email"
                        label="Email address"
                        name="email"
                        onChange={handleChange}
                        placeholder="you@example.com"
                        type="email"
                        value={values.email}
                    />
                    <FormField
                        autoComplete="current-password"
                        disabled={isSubmitting}
                        error={errors.password}
                        id="sign-in-password"
                        label="Password"
                        name="password"
                        onChange={handleChange}
                        placeholder="Enter your password"
                        type="password"
                        value={values.password}
                    />
                </div>
                <Button
                    className="w-full gap-2 disabled:pointer-events-none disabled:cursor-wait disabled:opacity-72 disabled:hover:brightness-100"
                    disabled={isSubmitting}
                    type="submit"
                >
                    {isSubmitting && (
                        <span
                            aria-hidden="true"
                            className="size-4 animate-spin rounded-full border-2 border-ink/40 border-t-ink motion-reduce:animate-none"
                        />
                    )}
                    {isSubmitting ? 'Signing in' : 'Sign in'}
                </Button>
            </form>
        </AuthFormPanel>
    );
}
