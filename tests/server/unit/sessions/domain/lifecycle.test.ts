import { describe, expect, it } from 'vitest';

import type { Session } from '@/server/sessions/domain/entities';
import { SessionStateConflictError } from '@/server/sessions/domain/errors';
import {
    assertDraftSession,
    assertNewDraftSession,
    assertSessionTransition,
} from '@/server/sessions/domain/lifecycle';

describe('session lifecycle', () => {
    it('allows an intake session without a pitch to receive its first draft', () => {
        expect(() => assertNewDraftSession(createSession())).not.toThrow();
    });

    it('rejects creating a second draft pitch for a session', () => {
        expect(() => assertNewDraftSession(createSession({ pitchId: 'pitch-id' }))).toThrow(
            SessionStateConflictError,
        );
    });

    it('requires an intake session to have a draft pitch for draft updates', () => {
        expect(() => assertDraftSession(createSession())).toThrow(SessionStateConflictError);
    });

    it('allows draft updates for an intake session with a pitch', () => {
        expect(() => assertDraftSession(createSession({ pitchId: 'pitch-id' }))).not.toThrow();
    });

    it('requires founder review before activation', () => {
        expect(() => assertSessionTransition('intake', 'active')).toThrow(
            SessionStateConflictError,
        );
    });

    it('allows an intake session to enter founder review', () => {
        expect(() => assertSessionTransition('intake', 'review')).not.toThrow();
    });

    it('allows a review session to become active', () => {
        expect(() => assertSessionTransition('review', 'active')).not.toThrow();
    });

    it('allows an active session to remain active for idempotent attachment', () => {
        expect(() => assertSessionTransition('active', 'active')).not.toThrow();
    });

    it('rejects returning an active session to intake', () => {
        expect(() => assertSessionTransition('active', 'intake')).toThrow(
            'The session cannot change in its current state.',
        );
    });
});

function createSession(overrides: Partial<Session> = {}): Session {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        activeBudgetMs: BigInt(600_000),
        activeDurationMs: BigInt(0),
        activeTimerStartedAt: null,
        completedAt: null,
        createdAt: now,
        id: 'session-id',
        pitchId: null,
        revision: BigInt(0),
        startedAt: null,
        status: 'intake',
        updatedAt: now,
        userId: 'user-id',
        ...overrides,
    };
}
