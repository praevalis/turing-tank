'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import {
    createDeckPitch as createDeckPitchApi,
    createTextPitch as createTextPitchApi,
    approvePitch as approvePitchApi,
    getSessionPitch,
    replaceDeck as replaceDeckApi,
    submitPitch as submitPitchApi,
    updatePitch as updatePitchApi,
} from '@/features/session/api';
import { isSessionInvalid, toUserMessage } from '@/features/session/errors';
import type { Pitch, PitchUpdates, Session } from '@/features/session/types';

interface SessionContextValue {
    approvePitch: () => Promise<void>;
    createPitch: (textInput: string, deckFile: File | undefined) => Promise<void>;
    refresh: () => Promise<void>;
    replaceDeck: (file: File) => Promise<Pitch>;
    submitPitch: () => Promise<void>;
    updatePitch: (updates: PitchUpdates) => Promise<Pitch>;
    errorMessage: string | undefined;
    isLoading: boolean;
    pitch: Pitch | null;
    session: Session | null;
}

interface SessionProviderProps {
    children: ReactNode;
    onSessionInvalid: () => void;
    sessionId: string;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

/**
 * Provides the route-scoped session flow to the rehearsal room.
 *
 * @param props Session identifier and room subtree.
 */
export function SessionProvider({ children, onSessionInvalid, sessionId }: SessionProviderProps) {
    const [pitch, setPitch] = useState<Pitch | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string>();

    const load = useCallback(
        async (isCancelled?: () => boolean) => {
            setIsLoading(true);
            setErrorMessage(undefined);

            try {
                const result = await getSessionPitch(sessionId);
                if (isCancelled?.() === true) return;
                setSession(result.session);
                setPitch(result.pitch);
                setIsLoading(false);
            } catch (error: unknown) {
                if (isCancelled?.() === true) return;
                if (isSessionInvalid(error)) {
                    onSessionInvalid();
                    return;
                }
                setErrorMessage(toUserMessage(error));
                setIsLoading(false);
            }
        },
        [onSessionInvalid, sessionId],
    );

    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => load(() => cancelled));

        return () => {
            cancelled = true;
        };
    }, [load]);

    const refresh = useCallback(async () => load(), [load]);

    async function createPitch(textInput: string, deckFile: File | undefined) {
        const result = await runMutation(
            deckFile === undefined
                ? () => createTextPitchApi(sessionId, textInput)
                : () => createDeckPitchApi(sessionId, deckFile, textInput),
            onSessionInvalid,
        );
        setPitch(result.pitch);
        setSession(result.session);
    }

    async function approvePitch() {
        const result = await runMutation(() => approvePitchApi(sessionId), onSessionInvalid);
        setPitch(result.pitch);
        setSession(result.session);
    }

    async function replaceDeck(file: File): Promise<Pitch> {
        if (pitch === null) {
            throw new Error('A pitch is required before replacing its deck.');
        }

        const nextPitch = await runMutation(() => replaceDeckApi(pitch.id, file), onSessionInvalid);
        setPitch(nextPitch);
        return nextPitch;
    }

    async function submitPitch() {
        const result = await runMutation(() => submitPitchApi(sessionId), onSessionInvalid);
        setPitch(result.pitch);
        setSession(result.session);
    }

    async function updatePitch(updates: PitchUpdates): Promise<Pitch> {
        const nextPitch = await runMutation(
            () => updatePitchApi(sessionId, updates),
            onSessionInvalid,
        );
        setPitch(nextPitch);
        return nextPitch;
    }

    const value: SessionContextValue = {
        approvePitch,
        createPitch,
        refresh,
        replaceDeck,
        submitPitch,
        updatePitch,
        errorMessage,
        isLoading,
        pitch,
        session,
    };

    return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Executes a session mutation and routes expired-session failures to auth recovery. */
async function runMutation<Result>(
    request: () => Promise<Result>,
    onSessionInvalid?: () => void,
): Promise<Result> {
    try {
        return await request();
    } catch (error: unknown) {
        if (isSessionInvalid(error)) {
            onSessionInvalid?.();
        }
        throw error;
    }
}

/**
 * Reads the current route-scoped session flow.
 *
 * @returns Session state and intake actions.
 * @throws {Error} When called outside a SessionProvider.
 */
export function useSession(): SessionContextValue {
    const context = useContext(SessionContext);
    if (context === undefined) {
        throw new Error('useSession must be used within SessionProvider.');
    }

    return context;
}
