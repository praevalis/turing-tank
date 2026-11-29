import { describe, expect, it } from 'vitest';

import { assertSessionTransition } from '@/server/sessions/domain/lifecycle';

describe('session lifecycle', () => {
    it('allows an intake session to become active', () => {
        expect(() => assertSessionTransition('intake', 'active')).not.toThrow();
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
