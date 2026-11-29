'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';

import { BlockError } from '@/components/ui/BlockError';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/stores/auth-store';

import { signUp } from '../auth-api';
import type { AuthFormSubmissionState, SignUpFieldErrors, SignUpFormValues } from '../types';
import { hasFieldErrors, validateSignUp } from '../validation';

import { AuthFormPanel } from './AuthFormPanel';

export function getSignUpServerErrors(error: unknown): SignUpFieldErrors {
    if (error instanceof ApiClientError && error.code === 'user_email_already_registered') {
        return { email: 'An account with this email already exists. Sign in to continue.' };
    }

    if (error instanceof ApiClientError && error.code === 'invalid_input') {
        const fieldErrors: SignUpFieldErrors = {};
        if (error.fieldErrors.displayName !== undefined) {
            fieldErrors.displayName = error.fieldErrors.displayName;
        }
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

export function getSignUpBlockError(fieldErrors: SignUpFieldErrors): string | undefined {
    if (Object.keys(fieldErrors).length > 0) {
        return undefined;
    }

    return 'We could not create your account. Try again.';
}

const initialValues: SignUpFormValues = {
    displayName: '',
    email: '',
    password: '',
};

export function SignUpForm() {
    const router = useRouter();
    const { refresh } = useAuth();
    const [values, setValues] = useState<SignUpFormValues>(initialValues);
    const [submission, setSubmission] = useState<AuthFormSubmissionState<SignUpFieldErrors>>({
        status: 'idle',
    });
    const errors = submission.status === 'error' ? submission.errors : {};
    const blockError = submission.status === 'error' ? submission.message : undefined;
    const isSubmitting = submission.status === 'submitting';

    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const { name: field, value } = event.currentTarget;
        if (field !== 'displayName' && field !== 'email' && field !== 'password') {
            return;
        }

        setValues((current) => ({ ...current, [field]: value }));
        if (submission.status === 'error') {
            setSubmission({ status: 'idle' });
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const validationErrors = validateSignUp(values);
        if (hasFieldErrors(validationErrors)) {
            setSubmission({ errors: validationErrors, status: 'error' });
            return;
        }

        setSubmission({ status: 'submitting' });
        try {
            await signUp({
                displayName: values.displayName.trim(),
                email: values.email.trim(),
                password: values.password,
            });
            await refresh();
            router.push('/');
        } catch (error: unknown) {
            const serverErrors = getSignUpServerErrors(error);
            setSubmission({
                errors: serverErrors,
                message: getSignUpBlockError(serverErrors),
                status: 'error',
            });
        }
    }

    return (
        <AuthFormPanel
            description="Set up the space where your rehearsals will live."
            headingId="sign-up-form-title"
            title="Create your account"
        >
            <form
                aria-busy={isSubmitting}
                aria-label="Sign up form"
                className="grid gap-9"
                onSubmit={handleSubmit}
            >
                {blockError !== undefined && <BlockError>{blockError}</BlockError>}
                <div className="grid gap-4">
                    <FormField
                        autoComplete="name"
                        disabled={isSubmitting}
                        error={errors.displayName}
                        id="sign-up-name"
                        label="Display name"
                        name="displayName"
                        onChange={handleChange}
                        placeholder="Your name"
                        type="text"
                        value={values.displayName}
                    />
                    <FormField
                        autoComplete="email"
                        disabled={isSubmitting}
                        error={errors.email}
                        id="sign-up-email"
                        label="Email address"
                        name="email"
                        onChange={handleChange}
                        placeholder="you@example.com"
                        type="email"
                        value={values.email}
                    />
                    <FormField
                        autoComplete="new-password"
                        disabled={isSubmitting}
                        error={errors.password}
                        id="sign-up-password"
                        label="Password"
                        name="password"
                        onChange={handleChange}
                        placeholder="Choose a password"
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
                    {isSubmitting ? 'Creating account' : 'Create account'}
                </Button>
            </form>
        </AuthFormPanel>
    );
}
