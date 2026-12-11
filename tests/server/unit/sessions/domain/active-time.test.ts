import { describe, expect, it } from 'vitest';

import type { Session } from '@/server/sessions/domain/entities';
import { SessionTimeBudgetExceededError } from '@/server/sessions/domain/errors';
import {
    assertActiveTimerCanStart,
    calculateActiveDuration,
} from '@/server/sessions/domain/lifecycle';

describe('session active-time lifecycle', () => {
    it('does not consume time while the timer is paused', () => {
        const session = createSession({ activeDurationMs: BigInt(2_000) });

        expect(calculateActiveDuration(session, atSeconds(20))).toBe(BigInt(2_000));
    });

    it('adds elapsed active time and caps it at the fixed budget', () => {
        const session = createSession({
            activeDurationMs: BigInt(8_000),
            activeTimerStartedAt: atSeconds(10),
        });

        expect(calculateActiveDuration(session, atSeconds(20))).toBe(BigInt(10_000));
    });

    it('rejects starting a timer after the budget is exhausted', () => {
        const session = createSession({ activeDurationMs: BigInt(10_000) });

        expect(() => assertActiveTimerCanStart(session)).toThrow(SessionTimeBudgetExceededError);
    });
});

function createSession(overrides: Partial<Session> = {}): Session {
    const now = atSeconds(0);
    return {
        activeBudgetMs: BigInt(10_000),
        activeDurationMs: BigInt(0),
        activeTimerStartedAt: null,
        completedAt: null,
        createdAt: now,
        id: 'session-id',
        pitchId: 'pitch-id',
        revision: BigInt(0),
        startedAt: now,
        status: 'active',
        updatedAt: now,
        userId: 'user-id',
        ...overrides,
    };
}

function atSeconds(seconds: number): Date {
    return new Date(seconds * 1_000);
}
