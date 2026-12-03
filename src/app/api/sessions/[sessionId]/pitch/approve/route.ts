import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { toPitchResponse } from '@/app/api/pitches/pitch-dtos';
import { createSessionIntakeApplication } from '@/server/sessions/composition';

import { toSessionResponse } from '../../../session-dtos';

interface SessionPitchApproveRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Approves the reviewed claims and activates the pitch session atomically. */
export async function POST(
    request: NextRequest,
    { params }: SessionPitchApproveRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionIntakeApplication> | undefined;

        try {
            const { sessionId } = await params;
            application = createSessionIntakeApplication();
            const result = await application.service.approveClaims(user.id, sessionId);

            return NextResponse.json({
                data: {
                    pitch: toPitchResponse(result.pitch),
                    session: toSessionResponse(result.session),
                },
            });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
