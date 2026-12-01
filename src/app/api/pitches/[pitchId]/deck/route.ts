import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseDeckPitchRequest, toPitchResponse } from '@/app/api/pitches/pitch-dtos';
import { createPitchesApplication } from '@/server/pitches/composition';

interface PitchRouteContext {
    params: Promise<{ pitchId: string }>;
}

/** Streams a private deck to its authenticated pitch owner. */
export async function GET(request: NextRequest, { params }: PitchRouteContext): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { pitchId } = await params;
            application = createPitchesApplication();
            const deck = await application.service.getDeck(user.id, pitchId);

            return new Response(new Uint8Array(deck.content), {
                headers: {
                    'Content-Disposition': `inline; filename="${encodeURIComponent(deck.originalFilename)}"`,
                    'Content-Length': String(deck.content.byteLength),
                    'Content-Type': deck.mediaType,
                },
            });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}

/** Uploads or replaces a deck attached to a draft pitch. */
export async function PUT(request: NextRequest, { params }: PitchRouteContext): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { pitchId } = await params;
            const { file } = await parseDeckPitchRequest(request);
            application = createPitchesApplication();
            const pitch = await application.service.replaceDeck(
                user.id,
                pitchId,
                file.name,
                file.type || 'application/octet-stream',
                new Uint8Array(await file.arrayBuffer()),
            );

            return NextResponse.json({ data: toPitchResponse(pitch) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
