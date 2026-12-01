import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { createPitchesApplication } from '@/server/pitches/composition';
import { PitchNotFoundError } from '@/server/pitches/domain/errors';

import { toPitchResponse } from '../pitch-dtos';

interface PitchRouteContext {
    params: Promise<{ pitchId: string }>;
}

/** Returns a founder's pitch and safe deck metadata for review. */
export async function GET(request: NextRequest, { params }: PitchRouteContext): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { pitchId } = await params;
            application = createPitchesApplication();
            const review = await application.service.getReview(user.id, pitchId);
            if (review === undefined) {
                throw new PitchNotFoundError();
            }

            return NextResponse.json({ data: toPitchResponse(review.pitch, review.asset) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
