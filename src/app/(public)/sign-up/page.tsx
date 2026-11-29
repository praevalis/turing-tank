import type { Metadata } from 'next';

import { AuthPage } from '@/features/auth/components/AuthPage';
import { SignUpForm } from '@/features/auth/components/SignUpForm';

export const metadata: Metadata = {
    description: 'Create a private place to rehearse your investor conversations.',
    title: 'Create your account | Turing Tank',
};

export default function SignUpPage() {
    return (
        <AuthPage
            alternateHref="/sign-in"
            alternateLabel="Sign in to your account"
            description="Create a private place to rehearse your pitch, test your claims, and study the panel's reasoning."
            heading="Make room for better questions"
            headingId="sign-up-page-title"
        >
            <SignUpForm />
        </AuthPage>
    );
}
