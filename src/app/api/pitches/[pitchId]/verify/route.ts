import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { createPitchesApplication } from '@/server/pitches/composition';
import { PitchNotFoundError } from '@/server/pitches/domain/errors';

import { toPitchResponse } from '../../pitch-dtos';

interface PitchRouteContext {
    params: Promise<{ pitchId: string }>;
}

/** Confirms a draft pitch and makes its content immutable. */
export async function POST(request: NextRequest, { params }: PitchRouteContext): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { pitchId } = await params;
            application = createPitchesApplication();
            const pitch = await application.service.verify(user.id, pitchId);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }

            return NextResponse.json({ data: toPitchResponse(pitch) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
