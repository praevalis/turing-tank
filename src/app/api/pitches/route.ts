import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { createPitchesApplication } from '@/server/pitches/composition';

import { toPitchResponse } from './pitch-dtos';

/** Lists the authenticated founder's pitches. */
export async function GET(request: NextRequest): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            application = createPitchesApplication();
            const pitches = await application.service.list(user.id);
            return NextResponse.json({ data: pitches.map((pitch) => toPitchResponse(pitch)) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
