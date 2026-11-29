import type {
    SignInFieldErrors,
    SignInFormValues,
    SignUpFieldErrors,
    SignUpFormValues,
} from './types';

const basicEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates sign-in fields before a network request is made.
 *
 * @param values Current sign-in form values.
 * @returns The first validation message for each invalid field.
 */
export function validateSignIn(values: SignInFormValues): SignInFieldErrors {
    const errors: SignInFieldErrors = {};
    addEmailError(errors, values.email);

    if (values.password.length === 0) {
        errors.password = 'Enter your password.';
    }

    return errors;
}

/**
 * Validates sign-up fields before a network request is made.
 *
 * @param values Current sign-up form values.
 * @returns The first validation message for each invalid field.
 */
export function validateSignUp(values: SignUpFormValues): SignUpFieldErrors {
    const errors: SignUpFieldErrors = {};
    if (values.displayName.trim().length === 0) {
        errors.displayName = 'Enter your name.';
    }

    addEmailError(errors, values.email);

    if (values.password.length === 0) {
        errors.password = 'Choose a password.';
    } else if (values.password.length < 12) {
        errors.password = 'Use at least 12 characters.';
    }

    return errors;
}

/**
 * Indicates whether a field error map contains at least one message.
 *
 * @param errors Field-level validation messages.
 * @returns True when a field needs attention.
 */
export function hasFieldErrors(errors: Partial<Record<string, string>>): boolean {
    return Object.values(errors).some((message) => message !== undefined);
}

function addEmailError(errors: Partial<Record<string, string>>, email: string): void {
    const normalizedEmail = email.trim();

    if (normalizedEmail.length === 0) {
        errors.email = 'Enter your email address.';
    } else if (!basicEmailPattern.test(normalizedEmail)) {
        errors.email = 'Enter a valid email address.';
    }
}
