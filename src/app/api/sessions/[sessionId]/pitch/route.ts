import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import {
    createTextPitchRequestSchema,
    parseDeckPitchRequest,
    toPitchResponse,
    updatePitchRequestSchema,
} from '@/app/api/pitches/pitch-dtos';
import { createPitchesApplication } from '@/server/pitches/composition';
import { PitchNotFoundError } from '@/server/pitches/domain/errors';
import {
    createSessionIntakeApplication,
    createSessionsApplication,
} from '@/server/sessions/composition';
import { SessionNotFoundError } from '@/server/sessions/domain/errors';

import {
    toSessionResponse,
    toSessionPanelResponse,
} from '../../session-dtos';

interface SessionPitchRouteContext {
    params: Promise<{ sessionId: string }>;
}

/** Creates and attaches the first draft pitch for an intake session. */
export async function POST(
    request: NextRequest,
    { params }: SessionPitchRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let sessionsApplication: ReturnType<typeof createSessionIntakeApplication> | undefined;

        try {
            sessionsApplication = createSessionIntakeApplication();

            const { sessionId } = await params;
            const result =
                request.headers.get('content-type')?.startsWith('multipart/form-data') === true
                    ? await createDeckPitch(user.id, sessionId, request, sessionsApplication)
                    : await createTextPitch(user.id, sessionId, request, sessionsApplication);

            return NextResponse.json(
                {
                    data: {
                        pitch: toPitchResponse(result.pitch),
                        session: toSessionResponse(result.session),
                    },
                },
                { status: 201 },
            );
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await sessionsApplication?.close();
        }
    });
}

/** Returns the draft pitch currently attached to an intake session. */
export async function GET(
    request: NextRequest,
    { params }: SessionPitchRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let sessionsApplication: ReturnType<typeof createSessionsApplication> | undefined;
        let pitchesApplication: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            const { sessionId } = await params;
            sessionsApplication = createSessionsApplication();
            const result = await sessionsApplication.service.get(user.id, sessionId);
            if (result === undefined) {
                throw new SessionNotFoundError();
            }
            if (result.session.pitchId === null) {
                return NextResponse.json({
                    data: { pitch: null, session: toSessionPanelResponse(result) },
                });
            }

            pitchesApplication = createPitchesApplication();
            const review = await pitchesApplication.service.getReview(
                user.id,
                result.session.pitchId,
            );
            if (review === undefined) {
                throw new PitchNotFoundError();
            }

            return NextResponse.json({
                data: {
                    pitch: toPitchResponse(review.pitch, review.asset),
                    session: toSessionPanelResponse(result),
                },
            });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await Promise.all([sessionsApplication?.close(), pitchesApplication?.close()]);
        }
    });
}

/** Progressively updates the draft pitch attached to an intake session. */
export async function PATCH(
    request: NextRequest,
    { params }: SessionPitchRouteContext,
): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let sessionsApplication: ReturnType<typeof createSessionIntakeApplication> | undefined;

        try {
            const { sessionId } = await params;
            sessionsApplication = createSessionIntakeApplication();

            const input = await parseRequestBody(request, updatePitchRequestSchema);
            const result = await sessionsApplication.service.updateDraft(user.id, sessionId, input);

            return NextResponse.json({ data: toPitchResponse(result.pitch) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await sessionsApplication?.close();
        }
    });
}

/** Creates a draft pitch from validated founder text input. */
async function createTextPitch(
    userId: string,
    sessionId: string,
    request: NextRequest,
    application: ReturnType<typeof createSessionIntakeApplication>,
) {
    const input = await parseRequestBody(request, createTextPitchRequestSchema);
    return application.service.createTextDraft(userId, sessionId, input.textInput);
}

/** Creates a draft pitch from validated multipart deck input. */
async function createDeckPitch(
    userId: string,
    sessionId: string,
    request: NextRequest,
    application: ReturnType<typeof createSessionIntakeApplication>,
) {
    const { fields, file } = await parseDeckPitchRequest(request);
    return application.service.createDeckDraft(
        userId,
        sessionId,
        fields.textInput,
        file.name,
        file.type || 'application/octet-stream',
        new Uint8Array(await file.arrayBuffer()),
    );
}
