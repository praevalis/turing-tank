import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { createSessionsApplication } from '@/server/sessions/composition';
import { SessionNotFoundError } from '@/server/sessions/domain/errors';

import { toSessionPanelResponse } from '../session-dtos';

interface SessionRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Returns an authenticated session and its current intake state. */
export async function GET(
    request: NextRequest,
    { params }: SessionRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionsApplication> | undefined;

        try {
            const { sessionId } = await params;
            application = createSessionsApplication();
            const result = await application.service.get(user.id, sessionId);
            if (result === undefined) {
                throw new SessionNotFoundError();
            }

            return NextResponse.json({ data: toSessionPanelResponse(result) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
