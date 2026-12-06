import { describe, expect, it, vi } from 'vitest';

import { createErrorResponse } from '@/app/api/error-response';
import { runApiRequest } from '@/app/api/request-context';
import { InvalidInputError, MalformedRequestError } from '@/server/platform/errors';
import { ModelUnavailableError } from '@/server/platform/llm/errors';
import { logger } from '@/server/platform/logging';

vi.mock('@/server/platform/logging', () => ({
    logger: {
        error: vi.fn(),
    },
}));

describe('API error responses', () => {
    it('returns a recoverable service-unavailable response without internal model attempts', async () => {
        const response = createErrorResponse(
            new ModelUnavailableError([
                {
                    clientId: 'private-client',
                    provider: 'groq',
                    model: 'example',
                    durationMs: 10,
                    outcome: 'rate_limited',
                },
            ]),
        );

        expect(response.status).toBe(503);
        await expect(response.json()).resolves.toEqual({
            error: {
                code: 'model_unavailable',
                message: 'Model generation is temporarily unavailable. Please retry.',
            },
        });
    });

    it('uses the request identifier from the request context', async () => {
        const request = new Request('http://localhost/api/example', {
            headers: { 'x-request-id': 'request-42' },
        });

        const response = await runApiRequest(request, () =>
            createErrorResponse(new MalformedRequestError()),
        );

        expect(response.headers.get('x-request-id')).toBe('request-42');
        await expect(response.json()).resolves.toMatchObject({
            error: {
                code: 'malformed_request',
                request_id: 'request-42',
            },
        });
    });

    it('serializes field-level invalid input details', async () => {
        const response = createErrorResponse(
            new InvalidInputError({
                email: 'Enter a valid email address.',
                password: 'Use at least 12 characters.',
            }),
        );

        await expect(response.json()).resolves.toMatchObject({
            error: {
                code: 'invalid_input',
                field_errors: {
                    email: 'Enter a valid email address.',
                    password: 'Use at least 12 characters.',
                },
            },
        });
    });

    it('logs unexpected failures with the request identifier', async () => {
        const error = new Error('database connection failed');
        const request = new Request('http://localhost/api/example', {
            headers: { 'x-request-id': 'request-43' },
        });

        const response = await runApiRequest(request, () => createErrorResponse(error));

        expect(response.status).toBe(500);
        expect(logger.error).toHaveBeenCalledWith(
            'api_request_failed',
            'An unexpected API request failure occurred.',
            error,
            { request_id: 'request-43' },
        );
    });
});
