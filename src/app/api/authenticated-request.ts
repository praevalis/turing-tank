import type { NextRequest } from 'next/server';

import { sessionCookieName } from '@/app/api/auth/cookies';
import { createErrorResponse } from '@/app/api/error-response';
import { runApiRequest } from '@/app/api/request-context';
import { createIdentityApplication } from '@/server/identity/composition';
import type { User } from '@/server/identity/domain/entities';

/**
 * Authenticates an API request and passes its user to the protected operation.
 *
 * The operation passes the user's ID explicitly to application services that access
 * user-owned records. Missing, expired, or revoked sessions fail before it runs.
 *
 * @param request Incoming Next.js API request.
 * @param operation Protected operation to run for the authenticated user.
 * @returns The operation response, or a stable API error response.
 */
export function runAuthenticatedApiRequest(
    request: NextRequest,
    operation: (user: User) => Promise<Response>,
): Promise<Response> {
    return runApiRequest(request, async () => {
        let application: ReturnType<typeof createIdentityApplication> | undefined;

        try {
            application = createIdentityApplication();
            const user = await application.service.getCurrentUser(
                request.cookies.get(sessionCookieName)?.value,
            );

            return await operation(user);
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
