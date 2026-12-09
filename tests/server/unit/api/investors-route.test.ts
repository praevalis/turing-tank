import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/investors/route';
import type { InvestorService } from '@/server/investors/application/investor-service';
import { createInvestorsApplication } from '@/server/investors/composition';

vi.mock('@/app/api/authenticated-request', () => ({
    runAuthenticatedApiRequest: vi.fn(
        (
            _request: NextRequest,
            operation: (user: { id: string }) => Promise<Response>,
        ): Promise<Response> => operation({ id: 'user-id' }),
    ),
}));
vi.mock('@/server/investors/composition', () => ({
    createInvestorsApplication: vi.fn(),
}));
vi.mock('@/server/platform/logging', () => ({
    logger: {
        error: vi.fn(),
    },
}));

describe('investor profiles route', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('returns only founder-facing active profiles', async () => {
        const listPublicProfiles = vi.fn(async () => [
            {
                displayName: 'Market & Growth',
                id: 'investor-market',
                investorKey: 'market-and-growth',
                profileDescription: 'Public profile',
                publicFocus: 'Demand and scale',
                revision: 1,
            },
        ]);
        vi.mocked(createInvestorsApplication).mockReturnValue({
            close: vi.fn(async () => {}),
            service: { listPublicProfiles } as unknown as InvestorService,
        });

        const response = await GET(new NextRequest('http://localhost/api/investors'));

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({
            data: [
                {
                    displayName: 'Market & Growth',
                    id: 'investor-market',
                    investorKey: 'market-and-growth',
                    profileDescription: 'Public profile',
                    publicFocus: 'Demand and scale',
                    revision: 1,
                },
            ],
        });
        expect(listPublicProfiles).toHaveBeenCalledWith('user-id');
    });
});
