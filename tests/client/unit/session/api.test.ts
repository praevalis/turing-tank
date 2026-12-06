import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    approvePitch,
    correctClaim,
    createDeckPitch,
    getSessionPitch,
    listClaims,
    rejectClaim,
} from '@/features/session/api';
import { ApiClientError } from '@/lib/api-client';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('session browser API', () => {
    it('decodes a resumable session pitch projection', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(
                        JSON.stringify({
                            data: {
                                pitch: {
                                    asset: {
                                        byteSize: '2048',
                                        checksum: 'checksum',
                                        createdAt: '2026-01-01T00:00:00.000Z',
                                        id: 'asset-id',
                                        mediaType: 'application/pdf',
                                        originalFilename: 'pitch.pdf',
                                        updatedAt: '2026-01-01T00:00:00.000Z',
                                        uploadStatus: 'ready',
                                    },
                                    createdAt: '2026-01-01T00:00:00.000Z',
                                    deckAssetId: 'asset-id',
                                    equityPercentage: null,
                                    fundraisingAmount: null,
                                    fundraisingCurrency: null,
                                    fundraisingUse: null,
                                    id: 'pitch-id',
                                    status: 'draft',
                                    textInput: null,
                                    updatedAt: '2026-01-01T00:00:00.000Z',
                                    valuationTerms: null,
                                },
                                session: {
                                    activeDurationMs: '0',
                                    completedAt: null,
                                    createdAt: '2026-01-01T00:00:00.000Z',
                                    id: 'session-id',
                                    pitchId: 'pitch-id',
                                    startedAt: null,
                                    status: 'intake',
                                    updatedAt: '2026-01-01T00:00:00.000Z',
                                },
                            },
                        }),
                        { headers: { 'Content-Type': 'application/json' }, status: 200 },
                    ),
            ),
        );

        await expect(getSessionPitch('session-id')).resolves.toMatchObject({
            pitch: { asset: { originalFilename: 'pitch.pdf' }, id: 'pitch-id' },
            session: { id: 'session-id', status: 'intake' },
        });
    });

    it('sends deck uploads as multipart form data without overriding the content type', async () => {
        const fetchMock =
            vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
        fetchMock.mockResolvedValue(
            new Response(
                JSON.stringify({
                    data: {
                        pitch: {
                            createdAt: '2026-01-01T00:00:00.000Z',
                            deckAssetId: 'asset-id',
                            equityPercentage: null,
                            fundraisingAmount: null,
                            fundraisingCurrency: null,
                            fundraisingUse: null,
                            id: 'pitch-id',
                            status: 'draft',
                            textInput: 'A short pitch.',
                            updatedAt: '2026-01-01T00:00:00.000Z',
                            valuationTerms: null,
                        },
                        session: {
                            activeDurationMs: '0',
                            completedAt: null,
                            createdAt: '2026-01-01T00:00:00.000Z',
                            id: 'session-id',
                            pitchId: 'pitch-id',
                            startedAt: null,
                            status: 'intake',
                            updatedAt: '2026-01-01T00:00:00.000Z',
                        },
                    },
                }),
                { headers: { 'Content-Type': 'application/json' }, status: 201 },
            ),
        );
        vi.stubGlobal('fetch', fetchMock);

        await createDeckPitch(
            'session-id',
            new File(['deck'], 'pitch.pdf', { type: 'application/pdf' }),
            'A short pitch.',
        );

        const [, request] = fetchMock.mock.calls[0] ?? [];
        expect(request).toMatchObject({ method: 'POST' });
        expect(new Headers(request?.headers).get('Content-Type')).toBeNull();
        expect(request?.body).toBeInstanceOf(FormData);
    });

    it('rejects malformed session projections at the browser boundary', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(JSON.stringify({ data: { session: { id: 'session-id' } } }), {
                        headers: { 'Content-Type': 'application/json' },
                        status: 200,
                    }),
            ),
        );

        await expect(getSessionPitch('session-id')).rejects.toEqual(
            new ApiClientError('invalid_response', 200, 'The session response was invalid.'),
        );
    });

    it('decodes claims for founder review', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () =>
                jsonResponse({
                    data: [claimPayload()],
                }),
            ),
        );

        await expect(listClaims('pitch-id')).resolves.toEqual([claimPayload()]);
    });

    it('sends claim correction and rejection commands to their resource routes', async () => {
        const fetchMock = vi.fn(async (input: RequestInfo | URL, _init: RequestInit) => {
            void _init;
            const url = String(input);
            const data = url.endsWith('/reject')
                ? { data: { ...claimPayload(), confirmationStatus: 'rejected' } }
                : {
                      data: {
                          ...claimPayload(),
                          id: 'successor-id',
                          claimText: 'Corrected claim.',
                      },
                  };
            return new Response(JSON.stringify(data), {
                headers: { 'Content-Type': 'application/json' },
                status: 200,
            });
        });
        vi.stubGlobal('fetch', fetchMock);

        await correctClaim('pitch-id', 'claim-id', 'Corrected claim.');
        await rejectClaim('pitch-id', 'claim-id');

        expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/pitches/pitch-id/claims/claim-id');
        expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
            body: JSON.stringify({ claimText: 'Corrected claim.' }),
            method: 'PATCH',
        });
        expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/pitches/pitch-id/claims/claim-id/reject');
        expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: 'POST' });
    });

    it('decodes the approval mutation projection', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () =>
                jsonResponse({
                    data: {
                        pitch: {
                            ...pitchPayload(),
                            status: 'verified',
                        },
                        session: {
                            ...sessionPayload(),
                            pitchId: 'pitch-id',
                            startedAt: '2026-01-01T00:00:00.000Z',
                            status: 'active',
                        },
                    },
                }),
            ),
        );

        await expect(approvePitch('session-id')).resolves.toMatchObject({
            pitch: { id: 'pitch-id', status: 'verified' },
            session: { id: 'session-id', status: 'active' },
        });
    });

    it('rejects malformed claim projections at the browser boundary', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({ data: [{ id: 'claim-id' }] })),
        );

        await expect(listClaims('pitch-id')).rejects.toEqual(
            new ApiClientError('invalid_response', 200, 'The session response was invalid.'),
        );
    });
});

function jsonResponse(payload: unknown): Response {
    return new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
    });
}

function claimPayload() {
    return {
        claimKind: 'customer',
        claimText: 'Independent clinics lose revenue to missed appointments.',
        confirmationStatus: 'pending',
        createdAt: '2026-01-01T00:00:00.000Z',
        id: 'claim-id',
        pitchId: 'pitch-id',
        supersededByClaimId: null,
        updatedAt: '2026-01-01T00:00:00.000Z',
    } as const;
}

function pitchPayload() {
    return {
        createdAt: '2026-01-01T00:00:00.000Z',
        deckAssetId: null,
        equityPercentage: null,
        fundraisingAmount: '100000',
        fundraisingCurrency: 'USD',
        fundraisingUse: 'Hiring',
        id: 'pitch-id',
        status: 'draft',
        textInput: 'Founder pitch.',
        updatedAt: '2026-01-01T00:00:00.000Z',
        valuationTerms: null,
    } as const;
}

function sessionPayload() {
    return {
        activeDurationMs: '0',
        completedAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        id: 'session-id',
        pitchId: null,
        startedAt: null,
        status: 'review',
        updatedAt: '2026-01-01T00:00:00.000Z',
    } as const;
}
