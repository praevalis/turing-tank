import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { createInvestorsApplication } from '@/server/investors/composition';

/** Lists active investor profiles without exposing private behavior contracts. */
export async function GET(request: NextRequest): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createInvestorsApplication> | undefined;

        try {
            application = createInvestorsApplication();
            const profiles = await application.service.listPublicProfiles(user.id);

            return NextResponse.json({
                data: profiles,
            });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
