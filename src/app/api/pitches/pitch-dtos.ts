import { z } from 'zod';

import { getFieldErrors, getFormValue } from '@/app/api/parse-request-body';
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

export const createTextPitchRequestSchema = z.object({
    textInput: z.string().trim().min(1).max(100_000),
});

export const updatePitchRequestSchema = z.object({
    textInput: z.string().trim().min(1).max(100_000).nullable().optional(),
    fundraisingAmount: fundraisingAmountSchema.nullable().optional(),
    fundraisingCurrency: currencySchema.nullable().optional(),
    fundraisingUse: fundraisingUseSchema.nullable().optional(),
    equityPercentage: equityPercentageSchema.nullable().optional(),
    valuationTerms: z.string().trim().max(2_000).nullable().optional(),
});

const createDeckPitchRequestSchema = z.object({
    textInput: z.string().trim().min(1).max(100_000).nullable().optional().default(null),
});

export type CreateDeckPitchRequest = z.output<typeof createDeckPitchRequestSchema>;

export interface PitchResponse {
    id: string;
    asset?: AssetResponse;
    deckAssetId: string | null;
    textInput: string | null;
    fundraisingAmount: string | null;
    fundraisingCurrency: string | null;
    fundraisingUse: string | null;
    equityPercentage: string | null;
    valuationTerms: string | null;
    status: Pitch['status'];
    createdAt: string;
    updatedAt: string;
}

export interface AssetResponse {
    id: string;
    byteSize: string;
    checksum: string;
    mediaType: string;
    originalFilename: string;
    uploadStatus: Asset['uploadStatus'];
    createdAt: string;
    updatedAt: string;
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
        textInput: getFormValue(formData, 'textInput'),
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
        id: pitch.id,
        deckAssetId: pitch.deckAssetId,
        textInput: pitch.textInput,
        fundraisingAmount: pitch.fundraisingAmount,
        fundraisingCurrency: pitch.fundraisingCurrency,
        fundraisingUse: pitch.fundraisingUse,
        equityPercentage: pitch.equityPercentage,
        valuationTerms: pitch.valuationTerms,
        status: pitch.status,
        createdAt: pitch.createdAt.toISOString(),
        updatedAt: pitch.updatedAt.toISOString(),
    };
}

function toAssetResponse(asset: Asset): AssetResponse {
    return {
        id: asset.id,
        byteSize: asset.byteSize.toString(),
        checksum: asset.checksum,
        mediaType: asset.mediaType,
        originalFilename: asset.originalFilename,
        uploadStatus: asset.uploadStatus,
        createdAt: asset.createdAt.toISOString(),
        updatedAt: asset.updatedAt.toISOString(),
    };
}
