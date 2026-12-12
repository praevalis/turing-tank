import { describe, expect, it } from 'vitest';

import { getIdempotencyKey, runApiRequest } from '@/app/api/request-context';
import { InvalidInputError } from '@/server/platform/errors';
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

    it('trims and returns a valid idempotency key', () => {
        const request = new Request('http://localhost/api/example', {
            headers: { 'idempotency-key': '  command-42  ' },
        });

        expect(getIdempotencyKey(request)).toBe('command-42');
    });

    it.each([
        ['missing', undefined],
        ['empty', '   '],
        ['too long', 'x'.repeat(201)],
    ])('rejects a %s idempotency key', (_description, key) => {
        const request = new Request('http://localhost/api/example', {
            headers: key === undefined ? {} : { 'idempotency-key': key },
        });

        expect(() => getIdempotencyKey(request)).toThrow(InvalidInputError);
    });
});
