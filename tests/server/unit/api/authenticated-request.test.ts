import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import type { IdentityUnitOfWork } from '@/server/identity/application/identity-ports';
import { IdentityService } from '@/server/identity/application/identity-service';
import { createIdentityApplication } from '@/server/identity/composition';
import type { User } from '@/server/identity/domain/entities';
import { SessionInvalidError } from '@/server/identity/domain/errors';
import { Argon2PasswordHasher } from '@/server/identity/security/argon2-password-hasher';
import { CryptographicSessionTokenGenerator } from '@/server/identity/security/session-token';

vi.mock('@/server/identity/composition', () => ({ createIdentityApplication: vi.fn() }));
vi.mock('@/server/platform/logging', () => ({
    logger: {
        error: vi.fn(),
    },
}));

const user: User = {
    createdAt: new Date('2026-11-27T10:00:00.000Z'),
    displayName: 'Ada Lovelace',
    email: 'ada@example.com',
    id: 'c95f68b8-826c-49de-a33f-e84eb639563a',
    updatedAt: new Date('2026-11-27T10:00:00.000Z'),
};

const unusedUnitOfWork: IdentityUnitOfWork = {
    async run<Result>(): Promise<Result> {
        throw new Error('The identity repository should not be used in this test.');
    },
};

describe('authenticated API requests', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('passes the session user to the protected operation', async () => {
        const { close, getCurrentUser } = mockIdentityApplication();
        getCurrentUser.mockResolvedValue(user);
        const operation = vi.fn(async (authenticatedUser: User) =>
            Response.json({ userId: authenticatedUser.id }),
        );
        const request = new NextRequest('http://localhost/api/protected', {
            headers: {
                cookie: 'turing_session=raw-session-token',
                'x-request-id': 'request-42',
            },
        });

        const response = await runAuthenticatedApiRequest(request, operation);

        expect(getCurrentUser).toHaveBeenCalledWith('raw-session-token');
        expect(operation).toHaveBeenCalledWith(user);
        await expect(response.json()).resolves.toEqual({ userId: user.id });
        expect(close).toHaveBeenCalledOnce();
    });

    it('rejects an invalid session before running the protected operation', async () => {
        const { close, getCurrentUser } = mockIdentityApplication();
        getCurrentUser.mockRejectedValue(new SessionInvalidError());
        const operation = vi.fn(async () => new Response(null, { status: 204 }));
        const request = new NextRequest('http://localhost/api/protected', {
            headers: { 'x-request-id': 'request-43' },
        });

        const response = await runAuthenticatedApiRequest(request, operation);

        expect(getCurrentUser).toHaveBeenCalledWith(undefined);
        expect(operation).not.toHaveBeenCalled();
        expect(response.status).toBe(401);
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'session_invalid', request_id: 'request-43' },
        });
        expect(close).toHaveBeenCalledOnce();
    });
});

function mockIdentityApplication() {
    const service = new IdentityService(
        unusedUnitOfWork,
        new Argon2PasswordHasher(),
        new CryptographicSessionTokenGenerator(),
        3_600,
    );
    const getCurrentUser = vi.spyOn(service, 'getCurrentUser');
    const close = vi.fn(async () => {});
    vi.mocked(createIdentityApplication).mockReturnValue({ close, service });

    return { close, getCurrentUser };
}
