'use client';

import Image from 'next/image';
import Link from 'next/link';

import { useAuth } from '@/stores/auth-store';

export function Navbar() {
    const { state } = useAuth();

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
                    <span className="text-sm font-semibold text-ink-muted">
                        {state.user.displayName}
                    </span>
                )}
            </nav>
        </header>
    );
}
