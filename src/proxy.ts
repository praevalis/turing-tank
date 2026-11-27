import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Establishes request metadata before a request reaches the application.
 *
 * Proxy is the sole owner of request identifier creation. Downstream API code only reads the
 * forwarded value from the request context.
 */
export function proxy(request: NextRequest): NextResponse {
    const requestId = request.headers.get('x-request-id') ?? randomUUID();
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-request-id', requestId);

    const response = NextResponse.next({
        request: {
            headers: requestHeaders,
        },
    });
    response.headers.set('x-request-id', requestId);

    return response;
}

export const config = {
    matcher: ['/api/:path*'],
};
