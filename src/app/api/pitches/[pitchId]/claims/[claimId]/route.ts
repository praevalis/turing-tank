import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import { claimCorrectionRequestSchema, toClaimResponse } from '@/app/api/pitches/claim-dtos';
import { createPitchesApplication } from '@/server/pitches/composition';

interface ClaimRouteContext {
    params: Promise<{ claimId: string; pitchId: string }>;
}

/** Creates a corrected successor for a pending founder-review claim. */
export async function PATCH(
    request: NextRequest,
    { params }: ClaimRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { claimId, pitchId } = await params;
            const input = await parseRequestBody(request, claimCorrectionRequestSchema);
            application = createPitchesApplication();
            const claim = await application.service.correctClaim(
                user.id,
                pitchId,
                claimId,
                input.claimText,
            );

            return NextResponse.json({ data: toClaimResponse(claim) }, { status: 201 });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
