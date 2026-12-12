import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import { getIdempotencyKey } from '@/app/api/request-context';
import { toInteractionResponse } from '@/app/api/sessions/interaction-dtos';
import { createSessionInteractionApplication } from '@/server/orchestration/composition';

const founderResponseRequestSchema = z.strictObject({
    investorDefinitionId: z.string().trim().min(1).max(200),
    response: z.string().trim().min(1).max(10_000),
});

interface InteractionResponseRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Submits a founder response for the current investor turn. */
export async function POST(
    request: NextRequest,
    { params }: InteractionResponseRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionInteractionApplication> | undefined;
        try {
            const { sessionId } = await params;
            const input = await parseRequestBody(request, founderResponseRequestSchema);
            application = createSessionInteractionApplication();
            const result = await application.service.founderResponse(
                user.id,
                sessionId,
                input.response,
                input.investorDefinitionId,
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
