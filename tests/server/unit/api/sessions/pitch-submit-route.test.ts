import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/sessions/[sessionId]/pitch/submit/route';
import type { SessionIntakeService } from '@/server/sessions/application/session-intake-service';
import { createSessionIntakeApplication } from '@/server/sessions/composition';
import { SessionStateConflictError } from '@/server/sessions/domain/errors';

vi.mock('@/app/api/authenticated-request', () => ({
    runAuthenticatedApiRequest: vi.fn(
        (
            _request: NextRequest,
            operation: (user: { id: string }) => Promise<Response>,
        ): Promise<Response> => operation({ id: 'user-id' }),
    ),
}));
vi.mock('@/server/sessions/composition', () => ({
    createSessionIntakeApplication: vi.fn(),
}));
vi.mock('@/server/platform/logging', () => ({
    logger: {
        error: vi.fn(),
    },
}));

describe('session pitch submit route', () => {
    const pitch = {
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        deckAssetId: null,
        equityPercentage: null,
        fundraisingAmount: '100000',
        fundraisingCurrency: 'USD',
        fundraisingUse: 'Hiring',
        id: 'pitch-id',
        status: 'draft' as const,
        textInput: 'Founder pitch',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        userId: 'user-id',
        valuationTerms: null,
    };
    const session = {
        activeDurationMs: BigInt(0),
        completedAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        id: 'session-id',
        pitchId: 'pitch-id',
        startedAt: null,
        status: 'review' as const,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        userId: 'user-id',
    };

    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('submits the session pitch for review', async () => {
        const submitDraft = vi.fn(async () => ({ pitch, session }));
        const application = createApplication({ submitDraft });
        vi.mocked(createSessionIntakeApplication).mockReturnValue(application);

        const request = new NextRequest('http://localhost/api/sessions/session-id/pitch/submit', {
            method: 'POST',
        });
        const response = await POST(request, {
            params: Promise.resolve({ sessionId: 'session-id' }),
        });

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toMatchObject({
            data: {
                pitch: { id: 'pitch-id', status: 'draft' },
                session: { id: 'session-id', status: 'review' },
            },
        });
        expect(submitDraft).toHaveBeenCalledWith('user-id', 'session-id');
    });

    it('returns a stable conflict response for an invalid session state', async () => {
        const submitDraft = vi.fn(async () => {
            throw new SessionStateConflictError();
        });
        const application = createApplication({ submitDraft });
        vi.mocked(createSessionIntakeApplication).mockReturnValue(application);

        const request = new NextRequest('http://localhost/api/sessions/session-id/pitch/submit', {
            method: 'POST',
        });
        const response = await POST(request, {
            params: Promise.resolve({ sessionId: 'session-id' }),
        });

        expect(response.status).toBe(409);
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'session_state_conflict' },
        });
    });
});

function createApplication(methods: {
    submitDraft: ReturnType<typeof vi.fn>;
}): ReturnType<typeof createSessionIntakeApplication> {
    return {
        close: vi.fn(async () => {}),
        service: methods as unknown as SessionIntakeService,
    };
}
