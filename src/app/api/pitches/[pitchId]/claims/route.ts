import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import { createPitchesApplication } from '@/server/pitches/composition';

import { createClaimRequestSchema, toClaimResponse } from '../../claim-dtos';

interface ClaimsRouteContext {
    params: Promise<{ pitchId: string }>;
}

/** Captures an initially unverified claim for an authenticated founder's pitch. */
export async function POST(
    request: NextRequest,
    { params }: ClaimsRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { pitchId } = await params;
            const input = await parseRequestBody(request, createClaimRequestSchema);
            application = createPitchesApplication();
            const claim = await application.service.createClaim(
                user.id,
                pitchId,
                input.claimText,
                input.claimKind,
            );

            return NextResponse.json({ data: toClaimResponse(claim) }, { status: 201 });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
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
