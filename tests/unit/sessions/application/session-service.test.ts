import { describe, expect, it, vi } from 'vitest';

import { SessionService } from '@/server/sessions/application/session-service';
import type { Session } from '@/server/sessions/domain/entities';
import type { SessionRepository, SessionUnitOfWork } from '@/server/sessions/domain/repositories';

describe('session service', () => {
    it('starts an intake session through the authenticated unit of work', async () => {
        const session = createSession();
        const sessions = createRepository(session);
        const service = new SessionService(createUnitOfWork(sessions));

        await expect(service.start('user-id')).resolves.toEqual(session);
        expect(sessions.create).toHaveBeenCalledWith('user-id');
    });

    it('attaches a verified pitch through the authenticated unit of work', async () => {
        const session = {
            ...createSession(),
            pitchId: 'pitch-id',
            startedAt: new Date('2026-01-01T00:00:01.000Z'),
            status: 'active' as const,
        };
        const sessions = createRepository(session);
        const service = new SessionService(createUnitOfWork(sessions));

        await expect(service.attachPitch('user-id', 'session-id', 'pitch-id')).resolves.toEqual(
            session,
        );
        expect(sessions.attachVerifiedPitch).toHaveBeenCalledWith('session-id', 'pitch-id');
    });

    it('returns no session when the repository cannot see it', async () => {
        const sessions: SessionRepository = {
            attachVerifiedPitch: vi.fn(async () => undefined),
            create: vi.fn(async () => createSession()),
            findById: vi.fn(async () => undefined),
        };
        const service = new SessionService(createUnitOfWork(sessions));

        await expect(service.get('other-user-id', 'session-id')).resolves.toBeUndefined();
        expect(sessions.findById).toHaveBeenCalledWith('session-id');
    });
});

function createSession(): Session {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        activeDurationMs: BigInt(0),
        completedAt: null,
        createdAt: now,
        id: 'session-id',
        pitchId: null,
        startedAt: null,
        status: 'intake',
        updatedAt: now,
        userId: 'user-id',
    };
}

function createRepository(session: Session): SessionRepository {
    return {
        attachVerifiedPitch: vi.fn(async () => session),
        create: vi.fn(async () => session),
        findById: vi.fn(async () => session),
    };
}

function createUnitOfWork(sessions: SessionRepository): SessionUnitOfWork {
    return {
        run: async <Result>(
            _userId: string,
            operation: (repositories: { sessions: SessionRepository }) => Promise<Result>,
        ): Promise<Result> => operation({ sessions }),
    };
}
