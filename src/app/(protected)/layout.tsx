'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { Button } from '@/components/ui/Button';
import { useAuth } from '@/stores/auth-store';

export default function ProtectedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    const router = useRouter();
    const { refresh, state } = useAuth();

    useEffect(() => {
        if (state.status === 'unauthenticated') {
            router.replace('/sign-in');
        }
    }, [router, state.status]);

    if (state.status === 'unauthenticated') {
        return null;
    }

    // TODO: Replace this tentative page error display with a shared PageError component.
    if (state.status === 'error') {
        return (
            <main className="grid min-h-dvh place-items-center bg-canvas px-5 text-ink md:px-8">
                <section className="w-full max-w-md rounded-xl bg-surface p-8 text-center shadow-surface">
                    <h1 className="font-display text-3xl leading-none">
                        We could not verify your session
                    </h1>
                    <p className="mt-4 text-sm text-ink-muted">
                        Check your connection and try again.
                    </p>
                    <Button
                        className="mt-8"
                        onClick={() => void refresh()}
                        size="md"
                        type="button"
                    >
                        Try again
                    </Button>
                </section>
            </main>
        );
    }

    return children;
}
