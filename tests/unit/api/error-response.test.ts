import { describe, expect, it } from 'vitest';

import { createErrorResponse } from '@/app/api/error-response';
import { runApiRequest } from '@/app/api/request-context';
import { InvalidRequestError } from '@/server/platform/errors';

describe('API error responses', () => {
    it('uses the request identifier from the request context', async () => {
        const request = new Request('http://localhost/api/example', {
            headers: { 'x-request-id': 'request-42' },
        });

        const response = await runApiRequest(request, () =>
            createErrorResponse(new InvalidRequestError()),
        );

        expect(response.headers.get('x-request-id')).toBe('request-42');
        await expect(response.json()).resolves.toMatchObject({
            error: {
                code: 'invalid_request',
                request_id: 'request-42',
            },
        });
    });
});
