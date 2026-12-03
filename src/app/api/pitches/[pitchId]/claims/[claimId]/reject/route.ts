import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { toClaimResponse } from '@/app/api/pitches/claim-dtos';
import { createPitchesApplication } from '@/server/pitches/composition';

interface ClaimRejectRouteContext {
    params: Promise<{ claimId: string; pitchId: string }>;
}

/** Explicitly rejects a pending founder-review claim without a successor. */
export async function POST(
    request: NextRequest,
    { params }: ClaimRejectRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { claimId, pitchId } = await params;
            application = createPitchesApplication();
            const claim = await application.service.rejectClaim(user.id, pitchId, claimId);

            return NextResponse.json({ data: toClaimResponse(claim) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
