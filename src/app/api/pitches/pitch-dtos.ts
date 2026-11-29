import { z } from 'zod';

import type { Asset, Pitch } from '@/server/pitches/domain/entities';
import { InvalidInputError, MalformedRequestError } from '@/server/platform/errors';

const decimalPattern = /^\d+(?:\.\d+)?$/;

const fundraisingAmountSchema = z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(decimalPattern, 'Enter a valid positive amount.');

const currencySchema = z
    .string()
    .trim()
    .min(3)
    .max(10)
    .transform((value) => value.toUpperCase());

const fundraisingUseSchema = z.string().trim().min(1).max(2_000);

const equityPercentageSchema = z
    .string()
    .trim()
    .max(6)
    .regex(decimalPattern, 'Enter a valid equity percentage.')
    .refine((value) => Number(value) >= 0 && Number(value) <= 100, {
        message: 'Equity percentage must be between 0 and 100.',
    });

const optionalTerms = {
    equityPercentage: equityPercentageSchema.nullable().optional().default(null),
    valuationTerms: z.string().trim().max(2_000).nullable().optional().default(null),
};

const requiredPitchFields = {
    fundraisingAmount: fundraisingAmountSchema,
    fundraisingCurrency: currencySchema,
    fundraisingUse: fundraisingUseSchema,
    ...optionalTerms,
};

export const createTextPitchRequestSchema = z.object({
    textInput: z.string().trim().min(1).max(100_000),
    ...requiredPitchFields,
});

export const updatePitchRequestSchema = z.object({
    textInput: z.string().trim().min(1).max(100_000).nullable(),
    ...requiredPitchFields,
});

const createDeckPitchRequestSchema = z.object(requiredPitchFields);

export type CreateDeckPitchRequest = z.output<typeof createDeckPitchRequestSchema>;

export interface PitchResponse {
    asset?: AssetResponse;
    createdAt: string;
    deckAssetId: string | null;
    equityPercentage: string | null;
    fundraisingAmount: string;
    fundraisingCurrency: string;
    fundraisingUse: string;
    id: string;
    status: Pitch['status'];
    textInput: string | null;
    updatedAt: string;
    valuationTerms: string | null;
}

export interface AssetResponse {
    byteSize: string;
    checksum: string;
    createdAt: string;
    id: string;
    mediaType: string;
    originalFilename: string;
    updatedAt: string;
    uploadStatus: Asset['uploadStatus'];
}

/**
 * Parses multipart deck input at the HTTP boundary.
 *
 * @param request Incoming request.
 * @returns Validated pitch fields and the uploaded file.
 * @throws {MalformedRequestError} When multipart form data cannot be read.
 * @throws {InvalidInputError} When a field or file is invalid.
 */
export async function parseDeckPitchRequest(
    request: Request,
): Promise<{ fields: CreateDeckPitchRequest; file: File }> {
    let formData: FormData;
    try {
        formData = await request.formData();
    } catch {
        throw new MalformedRequestError();
    }

    const parsed = createDeckPitchRequestSchema.safeParse({
        equityPercentage: getFormValue(formData, 'equityPercentage'),
        fundraisingAmount: getFormValue(formData, 'fundraisingAmount'),
        fundraisingCurrency: getFormValue(formData, 'fundraisingCurrency'),
        fundraisingUse: getFormValue(formData, 'fundraisingUse'),
        valuationTerms: getFormValue(formData, 'valuationTerms'),
    });
    const file = formData.get('deck');
    const fieldErrors = parsed.success ? {} : getFieldErrors(parsed.error);

    if (!(file instanceof File) || file.size === 0) {
        fieldErrors.deck = 'A non-empty deck file is required.';
    }

    if (!parsed.success || !(file instanceof File) || Object.keys(fieldErrors).length > 0) {
        throw new InvalidInputError(fieldErrors);
    }

    return { fields: parsed.data, file };
}

/** Converts a pitch and optional private asset metadata into its API response shape. */
export function toPitchResponse(pitch: Pitch, asset?: Asset): PitchResponse {
    return {
        ...(asset === undefined ? {} : { asset: toAssetResponse(asset) }),
        createdAt: pitch.createdAt.toISOString(),
        deckAssetId: pitch.deckAssetId,
        equityPercentage: pitch.equityPercentage,
        fundraisingAmount: pitch.fundraisingAmount,
        fundraisingCurrency: pitch.fundraisingCurrency,
        fundraisingUse: pitch.fundraisingUse,
        id: pitch.id,
        status: pitch.status,
        textInput: pitch.textInput,
        updatedAt: pitch.updatedAt.toISOString(),
        valuationTerms: pitch.valuationTerms,
    };
}

function getFieldErrors(error: z.ZodError): Record<string, string> {
    const fieldErrors: Record<string, string> = {};

    for (const issue of error.issues) {
        const field = issue.path[0];
        if (typeof field !== 'string' || fieldErrors[field] !== undefined) {
            continue;
        }

        fieldErrors[field] = issue.message;
    }

    return fieldErrors;
}

function getFormValue(formData: FormData, field: string): string | null {
    const value = formData.get(field);
    return typeof value === 'string' ? value : null;
}

function toAssetResponse(asset: Asset): AssetResponse {
    return {
        byteSize: asset.byteSize.toString(),
        checksum: asset.checksum,
        createdAt: asset.createdAt.toISOString(),
        id: asset.id,
        mediaType: asset.mediaType,
        originalFilename: asset.originalFilename,
        updatedAt: asset.updatedAt.toISOString(),
        uploadStatus: asset.uploadStatus,
    };
}
