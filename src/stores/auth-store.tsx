'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { getCurrentUser, signOut as signOutSession } from '@/features/auth/auth-api';
import type { AuthenticatedUser } from '@/features/auth/types';

type AuthState =
    | { status: 'loading'; user: null }
    | { status: 'authenticated'; user: AuthenticatedUser }
    | { status: 'unauthenticated'; user: null }
    | { status: 'error'; user: null };

interface AuthContextValue {
    refresh: () => Promise<void>;
    signOut: () => Promise<void>;
    state: AuthState;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function resolveAuthState(): Promise<AuthState> {
    try {
        const user = await getCurrentUser();
        return user === null
            ? { status: 'unauthenticated', user: null }
            : { status: 'authenticated', user };
    } catch {
        return { status: 'error', user: null };
    }
}

export function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
    const [state, setState] = useState<AuthState>({ status: 'loading', user: null });

    const refresh = useCallback(async () => {
        setState({ status: 'loading', user: null });
        setState(await resolveAuthState());
    }, []);

    const signOut = useCallback(async () => {
        await signOutSession();
        setState({ status: 'unauthenticated', user: null });
    }, []);

    useEffect(() => {
        let cancelled = false;

        void resolveAuthState().then((nextState) => {
            if (!cancelled) {
                setState(nextState);
            }
        });

        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <AuthContext.Provider value={{ refresh, signOut, state }}>{children}</AuthContext.Provider>
    );
}

/**
 * Reads the browser-facing projection of the current server session.
 *
 * @returns Session state and a method to refresh it after authentication changes.
 * @throws {Error} When called outside the root authentication provider.
 */
export function useAuth(): AuthContextValue {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within AuthProvider.');
    }

    return context;
}
