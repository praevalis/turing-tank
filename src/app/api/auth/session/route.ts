import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';

/** Returns the user represented by the current session cookie. */
export async function GET(request: NextRequest): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) =>
        NextResponse.json({ data: { user } }),
    );
}
