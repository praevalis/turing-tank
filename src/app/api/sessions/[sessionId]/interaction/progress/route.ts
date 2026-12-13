import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { toInteractionProgressResponse } from '@/app/api/sessions/interaction-dtos';
import { createSessionInteractionApplication } from '@/server/orchestration/composition';
import { InvalidInputError } from '@/server/platform/errors';

const progressQuerySchema = z.object({
    executionId: z.string().trim().min(1).max(200),
});

interface InteractionProgressRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Reads authorized graph-backed interaction progress and reconciles an expired timer. */
export async function GET(
    request: NextRequest,
    { params }: InteractionProgressRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionInteractionApplication> | undefined;
        try {
            const { sessionId } = await params;
            const parsed = progressQuerySchema.safeParse({
                executionId: request.nextUrl.searchParams.get('executionId'),
            });

            if (!parsed.success) {
                throw new InvalidInputError({ execution_id: 'A valid execution ID is required.' });
            }

            application = createSessionInteractionApplication();
            const progress = await application.service.getProgress(
                user.id,
                sessionId,
                parsed.data.executionId,
            );

            return NextResponse.json({ data: toInteractionProgressResponse(progress) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
