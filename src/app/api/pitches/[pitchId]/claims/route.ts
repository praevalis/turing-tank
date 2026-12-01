import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { createPitchesApplication } from '@/server/pitches/composition';

import { toClaimResponse } from '../../claim-dtos';

interface ClaimsRouteContext {
    params: Promise<{ pitchId: string }>;
}

/** Lists the claims captured for an authenticated founder's pitch. */
export async function GET(request: NextRequest, { params }: ClaimsRouteContext): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { pitchId } = await params;
            application = createPitchesApplication();
            const claims = await application.service.listClaims(user.id, pitchId);

            return NextResponse.json({ data: claims.map((claim) => toClaimResponse(claim)) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
