import type { Metadata } from 'next';

import { AuthPage } from '@/features/auth/components/AuthPage';
import { SignInForm } from '@/features/auth/components/SignInForm';

export const metadata: Metadata = {
    description: 'Sign in to continue preparing for your next investor conversation.',
    title: 'Sign in | Turing Tank',
};

export default function SignInPage() {
    return (
        <AuthPage
            alternateHref="/sign-up"
            alternateLabel="Join Turing Tank"
            description="Keep your pitches, sessions, and debriefs together before you face the room."
            heading="Return to your rehearsal"
            headingId="sign-in-page-title"
        >
            <SignInForm />
        </AuthPage>
    );
}
