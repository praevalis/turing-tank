export interface AuthenticatedUser {
    id: string;
    displayName: string;
    email: string;
}

export interface SignInFormValues {
    email: string;
    password: string;
}

export interface SignUpFormValues {
    displayName: string;
    email: string;
    password: string;
}

export type SignInFieldErrors = Partial<Record<keyof SignInFormValues, string>>;
export type SignUpFieldErrors = Partial<Record<keyof SignUpFormValues, string>>;

export type AuthFormSubmissionState<FieldErrors> =
    | { status: 'idle' }
    | { status: 'submitting' }
    | { errors: FieldErrors; message?: string; status: 'error' };
