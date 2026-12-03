import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/pitches/[pitchId]/claims/route';
import type { PitchIntakeService } from '@/server/pitches/application/pitch-intake-service';
import { createPitchesApplication } from '@/server/pitches/composition';
import { PitchNotFoundError } from '@/server/pitches/domain/errors';

vi.mock('@/app/api/authenticated-request', () => ({
    runAuthenticatedApiRequest: vi.fn(
        (
            _request: NextRequest,
            operation: (user: { id: string }) => Promise<Response>,
        ): Promise<Response> => operation({ id: 'user-id' }),
    ),
}));
vi.mock('@/server/pitches/composition', () => ({
    createPitchesApplication: vi.fn(),
}));
vi.mock('@/server/platform/logging', () => ({
    logger: {
        error: vi.fn(),
    },
}));

describe('claims API routes', () => {
    const claim = {
        claimKind: 'customer' as const,
        claimText: 'Independent clinics lose revenue to missed appointments.',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        confirmationStatus: 'pending' as const,
        id: 'claim-id',
        pitchId: 'pitch-id',
        supersededByClaimId: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('lists claims for review', async () => {
        const listClaims = vi.fn(async () => [claim]);
        const application = createApplication({ listClaims });
        vi.mocked(createPitchesApplication).mockReturnValue(application);

        const request = new NextRequest('http://localhost/api/pitches/pitch-id/claims');
        const response = await GET(request, { params: Promise.resolve({ pitchId: 'pitch-id' }) });

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toMatchObject({
            data: [
                {
                    id: 'claim-id',
                    confirmationStatus: 'pending',
                },
            ],
        });
        expect(listClaims).toHaveBeenCalledWith('user-id', 'pitch-id');
    });

    it('returns a stable not-found response for an inaccessible pitch', async () => {
        const listClaims = vi.fn(async () => {
            throw new PitchNotFoundError();
        });
        const application = createApplication({ listClaims });
        vi.mocked(createPitchesApplication).mockReturnValue(application);

        const request = new NextRequest('http://localhost/api/pitches/missing/claims');
        const response = await GET(request, { params: Promise.resolve({ pitchId: 'missing' }) });

        expect(response.status).toBe(404);
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'pitch_not_found' },
        });
    });
});

function createApplication(methods: {
    listClaims: ReturnType<typeof vi.fn>;
}): ReturnType<typeof createPitchesApplication> {
    return {
        close: vi.fn(async () => {}),
        service: methods as unknown as PitchIntakeService,
    };
}
