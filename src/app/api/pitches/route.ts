import { NextRequest, NextResponse } from 'next/server';

import { runAuthenticatedApiRequest } from '@/app/api/authenticated-request';
import { createErrorResponse } from '@/app/api/error-response';
import { parseRequestBody } from '@/app/api/parse-request-body';
import { createPitchesApplication } from '@/server/pitches/composition';

import { createTextPitchRequestSchema, parseDeckPitchRequest, toPitchResponse } from './pitch-dtos';

/** Creates a draft pitch from short text or a private deck upload. */
export async function POST(request: NextRequest): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            if (request.headers.get('content-type')?.startsWith('multipart/form-data') === true) {
                const { fields, file } = await parseDeckPitchRequest(request);
                application = createPitchesApplication();
                const pitch = await application.service.createDeckDraft(
                    user.id,
                    fields.fundraisingAmount,
                    fields.fundraisingCurrency,
                    fields.fundraisingUse,
                    file.name,
                    file.type || 'application/octet-stream',
                    new Uint8Array(await file.arrayBuffer()),
                    fields.equityPercentage,
                    fields.valuationTerms,
                );

                return NextResponse.json({ data: toPitchResponse(pitch) }, { status: 201 });
            }

            const input = await parseRequestBody(request, createTextPitchRequestSchema);
            application = createPitchesApplication();
            const pitch = await application.service.createTextDraft(
                user.id,
                input.textInput,
                input.fundraisingAmount,
                input.fundraisingCurrency,
                input.fundraisingUse,
                input.equityPercentage,
                input.valuationTerms,
            );

            return NextResponse.json({ data: toPitchResponse(pitch) }, { status: 201 });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}

/** Lists the authenticated founder's pitches. */
export async function GET(request: NextRequest): Promise<Response> {
    return runAuthenticatedApiRequest(request, async (user) => {
        let application: ReturnType<typeof createPitchesApplication> | undefined;

        try {
            application = createPitchesApplication();
            const pitches = await application.service.list(user.id);
            return NextResponse.json({ data: pitches.map((pitch) => toPitchResponse(pitch)) });
        } catch (error: unknown) {
            return createErrorResponse(error);
        } finally {
            await application?.close();
        }
    });
}
