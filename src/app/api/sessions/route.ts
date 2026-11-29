import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { createSessionsApplication } from '@/server/sessions/composition';

import { toSessionResponse } from './session-dtos';

/** Starts an authenticated session in intake state. */
export async function POST(request: NextRequest): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createSessionsApplication> | undefined;

        try {
            application = createSessionsApplication();
            const session = await application.service.start(user.id);
            return NextResponse.json({ data: toSessionResponse(session) }, { status: 201 });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
