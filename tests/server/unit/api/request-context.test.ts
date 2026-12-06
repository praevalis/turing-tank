import { describe, expect, it } from 'vitest';

import { runApiRequest } from '@/app/api/request-context';
import { getRequestContext } from '@/server/platform/request-context';

describe('API request context adapter', () => {
    it('forwards request identifiers into the platform context', async () => {
        const request = new Request('http://localhost/api/example', {
            headers: { 'x-request-id': 'request-42' },
        });

        await runApiRequest(request, async () => {
            expect(getRequestContext()).toEqual({ requestId: 'request-42' });
        });
    });

    it('leaves the identifier absent when the request has no forwarded value', async () => {
        const request = new Request('http://localhost/api/example');

        await runApiRequest(request, async () => {
            expect(getRequestContext()).toEqual({});
        });
    });
});
