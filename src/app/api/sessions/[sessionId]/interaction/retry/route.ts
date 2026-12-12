import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { getIdempotencyKey } from '@/app/api/request-context';
import { toInteractionResponse } from '@/app/api/sessions/interaction-dtos';
import { createSessionInteractionApplication } from '@/server/orchestration/composition';

interface InteractionRetryRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Retries a recorded graph failure for an active session. */
export async function POST(
    request: NextRequest,
    { params }: InteractionRetryRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionInteractionApplication> | undefined;
        try {
            const { sessionId } = await params;
            application = createSessionInteractionApplication();
            const result = await application.service.retry(
                user.id,
                sessionId,
                getIdempotencyKey(request),
            );
            return NextResponse.json({ data: toInteractionResponse(result) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
