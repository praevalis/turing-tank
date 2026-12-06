import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { parseRequestBody } from '@/app/api/parse-request-body';

describe('parseRequestBody', () => {
    it('preserves the first validation issue for each top-level field', async () => {
        const request = new Request('http://localhost/api/example', {
            body: JSON.stringify({ email: 'invalid', password: 'short' }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        });

        await expect(
            parseRequestBody(
                request,
                z.object({
                    email: z.email(),
                    password: z.string().min(12),
                }),
            ),
        ).rejects.toMatchObject({
            code: 'invalid_input',
            fieldErrors: {
                email: expect.any(String),
                password: expect.any(String),
            },
        });
    });

    it('distinguishes malformed JSON from invalid field values', async () => {
        const request = new Request('http://localhost/api/example', {
            body: '{',
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        });

        await expect(
            parseRequestBody(request, z.object({ email: z.email() })),
        ).rejects.toMatchObject({
            code: 'malformed_request',
        });
    });
});
