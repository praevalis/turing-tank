import { createHash } from 'node:crypto';

import { NextRequest } from 'next/server';
import { z } from 'zod';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { toInteractionProgressResponse } from '@/app/api/sessions/interaction-dtos';
import { createSessionInteractionApplication } from '@/server/orchestration/composition';
import { InvalidInputError, TuringError } from '@/server/platform/errors';

const streamQuerySchema = z.object({
    executionId: z.string().trim().min(1).max(200),
});

interface InteractionStreamRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Streams authorized, durable interaction progress without starting graph work. */
export async function GET(
    request: NextRequest,
    { params }: InteractionStreamRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionInteractionApplication> | undefined;
        try {
            const { sessionId } = await params;
            const parsed = streamQuerySchema.safeParse({
                executionId: request.nextUrl.searchParams.get('executionId'),
            });

            if (!parsed.success) {
                throw new InvalidInputError({ execution_id: 'A valid execution ID is required.' });
            }

            application = createSessionInteractionApplication();
            const service = application.service;
            let cancelled = false;

            const stream = new ReadableStream<Uint8Array>({
                start: async (controller) => {
                    const encoder = new TextEncoder();
                    let previousPayload: string | undefined;

                    try {
                        for (let attempt = 0; attempt < 30 && !cancelled; attempt += 1) {
                            const progress = await service.getProgress(
                                user.id,
                                sessionId,
                                parsed.data.executionId,
                            );
                            const payload = JSON.stringify(toInteractionProgressResponse(progress));
                            const payloadIdentity = createHash('sha256')
                                .update(payload)
                                .digest('hex');
                            const eventId = `${progress.execution.id}:${payloadIdentity}`;

                            if (payload !== previousPayload) {
                                controller.enqueue(
                                    encoder.encode(
                                        `id: ${eventId}\nevent: progress\ndata: ${payload}\n\n`,
                                    ),
                                );
                                previousPayload = payload;
                            } else {
                                controller.enqueue(encoder.encode(': keep-alive\n\n'));
                            }

                            if (
                                progress.progressStatus === 'completed' ||
                                progress.progressStatus === 'failed' ||
                                progress.progressStatus === 'stale' ||
                                progress.progressStatus === 'time_expired'
                            ) {
                                break;
                            }

                            await new Promise<void>((resolve) => setTimeout(resolve, 1_000));
                        }
                    } catch (error: unknown) {
                        const code = error instanceof TuringError ? error.code : 'internal_error';
                        controller.enqueue(
                            encoder.encode(
                                `event: error\ndata: ${JSON.stringify({ error: { code } })}\n\n`,
                            ),
                        );
                    } finally {
                        controller.close();
                        await application?.close();
                    }
                },
                cancel: () => {
                    cancelled = true;
                },
            });

            return new Response(stream, {
                headers: {
                    'Cache-Control': 'no-cache, no-store, must-revalidate',
                    Connection: 'keep-alive',
                    'Content-Type': 'text/event-stream; charset=utf-8',
                    'X-Accel-Buffering': 'no',
                },
            });
        } catch (error: unknown) {
            await application?.close();
            return createErrorResponse(error);
        }
    });
}
