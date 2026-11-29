'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { useAuth } from '@/stores/auth-store';

export function Navbar() {
    const router = useRouter();
    const { signOut, state } = useAuth();
    const [isSigningOut, setIsSigningOut] = useState(false);
    const [signOutError, setSignOutError] = useState<string | undefined>();

    async function handleSignOut() {
        setIsSigningOut(true);
        setSignOutError(undefined);

        try {
            await signOut();
            router.replace('/');
        } catch {
            setSignOutError('Could not sign you out. Try again.');
        } finally {
            setIsSigningOut(false);
        }
    }

    return (
        <header className="public-page-container flex h-18 items-center md:h-23">
            <nav
                aria-label="Primary navigation"
                className="flex w-full items-center justify-between"
            >
                <Link className="inline-flex items-center" href="/">
                    <Image
                        alt="Turing Tank home"
                        className="h-9 w-auto md:h-11"
                        height={44}
                        src="/brand/logo.svg"
                        width={180}
                    />
                </Link>
                {state.status === 'authenticated' && (
                    <Dropdown
                        contentLabel="Account details"
                        onOpenChange={(isOpen) => {
                            if (isOpen) {
                                setSignOutError(undefined);
                            }
                        }}
                        openTriggerClassName="brightness-110"
                        panelClassName="bg-gradient-to-br from-accent-deep to-accent-night shadow-surface w-64 rounded-lg px-6 py-5 [clip-path:polygon(0_0,96%_0,100%_10px,100%_100%,0_100%)]"
                        trigger={
                            <>
                                <Image
                                    alt=""
                                    aria-hidden="true"
                                    className="h-5 w-6 object-contain"
                                    height={24}
                                    src="/illustrations/person-chalkboard.svg"
                                    width={30}
                                />
                                <span className="hidden lg:inline">{state.user.displayName}</span>
                                <svg
                                    aria-hidden="true"
                                    className="hidden size-4 lg:block"
                                    fill="none"
                                    viewBox="0 0 16 16"
                                >
                                    <path
                                        d="m4 6 4 4 4-4"
                                        stroke="currentColor"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="1.5"
                                    />
                                </svg>
                            </>
                        }
                        triggerAriaLabel={`Account menu for ${state.user.displayName}`}
                        triggerClassName="surface-stage-overlay inline-flex h-10 w-10 items-center justify-center gap-0 rounded-md px-0 text-sm font-semibold text-ink transition-[filter] duration-150 hover:brightness-110 lg:h-auto lg:min-h-10 lg:w-auto lg:justify-start lg:gap-2 lg:px-5"
                    >
                        <div>
                            <p className="text-base font-semibold leading-tight text-ink">
                                {state.user.displayName}
                            </p>
                            <p className="mt-1 truncate text-sm text-ink-muted">
                                {state.user.email}
                            </p>
                        </div>
                        <Button
                            className="mt-5 min-h-11 w-full gap-2 px-4 text-sm md:min-h-11 md:px-4 md:text-sm disabled:pointer-events-none disabled:cursor-wait disabled:opacity-72"
                            disabled={isSigningOut}
                            onClick={handleSignOut}
                            variant="secondary"
                        >
                            <svg
                                aria-hidden="true"
                                className="size-4"
                                fill="none"
                                viewBox="0 0 18 18"
                            >
                                <path
                                    d="M8 3.5H4.5v11H8M8.5 9h5m0 0-2-2m2 2-2 2"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="1.4"
                                />
                            </svg>
                            {isSigningOut ? 'Signing out' : 'Sign out'}
                        </Button>
                        {signOutError !== undefined && (
                            <p className="mt-3 text-sm leading-snug text-error-ink" role="alert">
                                {signOutError}
                            </p>
                        )}
                    </Dropdown>
                )}
            </nav>
        </header>
    );
}
