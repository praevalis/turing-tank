import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiClientError, requestJson } from '@/lib/api-client';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('requestJson', () => {
    it('decodes successful JSON responses and applies same-origin defaults', async () => {
        const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
            const headers = new Headers(init?.headers);
            expect(init?.credentials).toBe('same-origin');
            expect(headers.get('Accept')).toBe('application/json');

            return new Response(JSON.stringify({ data: { value: 'ok' } }), {
                headers: { 'Content-Type': 'application/json' },
                status: 200,
            });
        });
        vi.stubGlobal('fetch', fetchMock);

        await expect(
            requestJson('/api/example', { method: 'GET' }, (payload) => {
                if (
                    typeof payload !== 'object' ||
                    payload === null ||
                    !('data' in payload) ||
                    typeof payload.data !== 'object' ||
                    payload.data === null ||
                    !('value' in payload.data) ||
                    payload.data.value !== 'ok'
                ) {
                    throw new Error('Unexpected response.');
                }

                return payload.data.value;
            }),
        ).resolves.toBe('ok');
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/example',
            expect.objectContaining({ credentials: 'same-origin', method: 'GET' }),
        );
    });

    it('normalizes a structured API error into an ApiClientError', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(
                        JSON.stringify({
                            error: {
                                code: 'example_failed',
                                field_errors: {
                                    email: 'Enter a valid email address.',
                                },
                                message: 'The example failed.',
                            },
                        }),
                        { status: 409 },
                    ),
            ),
        );

        await expect(requestJson('/api/example', { method: 'GET' }, () => null)).rejects.toEqual(
            new ApiClientError('example_failed', 409, 'The example failed.', {
                email: 'Enter a valid email address.',
            }),
        );
    });

    it('uses a stable fallback for malformed unauthorized responses', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response('not-json', { status: 401 })),
        );

        await expect(requestJson('/api/example', { method: 'GET' }, () => null)).rejects.toEqual(
            new ApiClientError('session_invalid', 401, 'The session is invalid or has expired.'),
        );
    });
});
