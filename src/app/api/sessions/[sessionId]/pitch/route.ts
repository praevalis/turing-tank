import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import { createSessionsApplication } from '@/server/sessions/composition';
import { SessionNotFoundError } from '@/server/sessions/domain/errors';

import { attachPitchRequestSchema, toSessionResponse } from '../../session-dtos';

interface SessionPitchRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Attaches a verified pitch and starts the active session phase. */
export async function PUT(
    request: NextRequest,
    { params }: SessionPitchRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionsApplication> | undefined;

        try {
            const { sessionId } = await params;
            const input = await parseRequestBody(request, attachPitchRequestSchema);
            application = createSessionsApplication();
            const session = await application.service.attachPitch(
                user.id,
                sessionId,
                input.pitchId,
            );
            if (session === undefined) {
                throw new SessionNotFoundError();
            }

            return NextResponse.json({ data: toSessionResponse(session) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
