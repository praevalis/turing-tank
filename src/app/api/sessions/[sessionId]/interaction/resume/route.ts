import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import { toInteractionResponse } from '@/app/api/sessions/interaction-dtos';
import { createSessionInteractionApplication } from '@/server/orchestration/composition';

const resumeRequestSchema = z.strictObject({
    executionId: z.string().trim().min(1).max(200),
});

interface InteractionResumeRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Resumes an interrupted graph execution from its durable checkpoint. */
export async function POST(
    request: NextRequest,
    { params }: InteractionResumeRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionInteractionApplication> | undefined;
        try {
            const { sessionId } = await params;
            const input = await parseRequestBody(request, resumeRequestSchema);
            application = createSessionInteractionApplication();
            const result = await application.service.resume(user.id, sessionId, input.executionId);
            return NextResponse.json({ data: toInteractionResponse(result) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
