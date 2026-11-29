import { NextResponse } from 'next/server';

import { getSessionCookieOptions, sessionCookieName } from '@/app/api/auth/cookies';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import { runApiRequest } from '@/app/api/request-context';
import { createIdentityApplication } from '@/server/identity/composition';

import { signUpRequestSchema } from '../auth-dtos';

/** Registers a password-based identity. */
export async function POST(request: Request): Promise<Response> {
    return runApiRequest(request, async () => {
        let application: ReturnType<typeof createIdentityApplication> | undefined;

        try {
            const input = await parseRequestBody(request, signUpRequestSchema);
            application = createIdentityApplication();
            const session = await application.service.signUp(
                input.email,
                input.password,
                input.displayName,
            );

            const response = NextResponse.json({ data: { user: session.user } }, { status: 201 });

            response.cookies.set(
                sessionCookieName,
                session.token,
                getSessionCookieOptions(session.expiresAt),
            );

            return response;
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
