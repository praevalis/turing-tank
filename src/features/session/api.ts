import { ApiClientError, isRecord, requestJson } from '@/lib/api-client';

import type {
    Asset,
    Claim,
    ClaimConfirmationStatus,
    ClaimKind,
    Pitch,
    PitchUpdates,
    Session,
    SessionPitchMutationResponse,
    SessionPitchResponse,
} from './types';

/**
 * Creates a new rehearsal session.
 *
 * @returns The created session.
 */
export async function createSession(): Promise<Session> {
    return requestJson('/api/sessions', { method: 'POST' }, (payload) =>
        readData(payload, readSession),
    );
}

/**
 * Loads the session and its current pitch draft.
 *
 * @param sessionId Session identifier.
 * @returns Session and pitch data.
 */
export async function getSessionPitch(sessionId: string): Promise<SessionPitchResponse> {
    return requestJson(
        `/api/sessions/${encodeURIComponent(sessionId)}/pitch`,
        { cache: 'no-store', method: 'GET' },
        (payload) => {
            if (!isRecord(payload) || !isRecord(payload.data)) {
                throw invalidResponse();
            }

            return {
                pitch: payload.data.pitch === null ? null : readPitch(payload.data.pitch),
                session: readSession(payload.data.session),
            };
        },
    );
}

/**
 * Creates a text-only pitch draft.
 *
 * @param sessionId Session identifier.
 * @param textInput Founder-provided pitch context.
 * @returns The created pitch and updated session.
 */
export async function createTextPitch(
    sessionId: string,
    textInput: string,
): Promise<SessionPitchMutationResponse> {
    return requestJson(
        `/api/sessions/${encodeURIComponent(sessionId)}/pitch`,
        {
            body: JSON.stringify({ textInput }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        },
        readSessionPitchMutation,
    );
}

/**
 * Creates a pitch draft with an uploaded deck.
 *
 * @param sessionId Session identifier.
 * @param file PDF deck file.
 * @param textInput Optional founder-provided pitch context.
 * @returns The created pitch and updated session.
 */
export async function createDeckPitch(
    sessionId: string,
    file: File,
    textInput: string,
): Promise<SessionPitchMutationResponse> {
    const formData = new FormData();
    formData.set('deck', file);
    if (textInput.trim().length > 0) {
        formData.set('textInput', textInput);
    }

    return requestJson(
        `/api/sessions/${encodeURIComponent(sessionId)}/pitch`,
        { body: formData, method: 'POST' },
        readSessionPitchMutation,
    );
}

/**
 * Replaces the deck attached to an existing pitch.
 *
 * @param pitchId Pitch identifier.
 * @param file Replacement PDF deck.
 * @returns The updated pitch.
 */
export async function replaceDeck(pitchId: string, file: File): Promise<Pitch> {
    const formData = new FormData();
    formData.set('deck', file);

    return requestJson(
        `/api/pitches/${encodeURIComponent(pitchId)}/deck`,
        { body: formData, method: 'PUT' },
        (payload) => readData(payload, readPitch),
    );
}

/**
 * Applies partial intake changes to the current pitch.
 *
 * @param sessionId Session identifier.
 * @param updates Fields to update.
 * @returns The updated pitch.
 */
export async function updatePitch(sessionId: string, updates: PitchUpdates): Promise<Pitch> {
    return requestJson(
        `/api/sessions/${encodeURIComponent(sessionId)}/pitch`,
        {
            body: JSON.stringify(updates),
            headers: { 'Content-Type': 'application/json' },
            method: 'PATCH',
        },
        (payload) => readData(payload, readPitch),
    );
}

/**
 * Submits the pitch for the next backend workflow stage.
 *
 * @param sessionId Session identifier.
 * @returns The submitted pitch and updated session.
 */
export async function submitPitch(sessionId: string): Promise<SessionPitchMutationResponse> {
    return requestJson(
        `/api/sessions/${encodeURIComponent(sessionId)}/pitch/submit`,
        { method: 'POST' },
        readSessionPitchMutation,
    );
}

/**
 * Lists the claims awaiting founder review for a pitch.
 *
 * @param pitchId Pitch identifier.
 * @returns The pitch claim history ordered by the API.
 */
export async function listClaims(pitchId: string): Promise<ReadonlyArray<Claim>> {
    return requestJson(
        `/api/pitches/${encodeURIComponent(pitchId)}/claims`,
        { cache: 'no-store', method: 'GET' },
        (payload) => {
            if (!isRecord(payload) || !Array.isArray(payload.data)) {
                throw invalidResponse();
            }

            return payload.data.map(readClaim);
        },
    );
}

/**
 * Creates a corrected successor for a pending claim.
 *
 * @param pitchId Pitch identifier.
 * @param claimId Claim being corrected.
 * @param claimText Corrected claim text.
 * @returns The new pending claim.
 */
export async function correctClaim(
    pitchId: string,
    claimId: string,
    claimText: string,
): Promise<Claim> {
    return requestJson(
        `/api/pitches/${encodeURIComponent(pitchId)}/claims/${encodeURIComponent(claimId)}`,
        {
            body: JSON.stringify({ claimText }),
            headers: { 'Content-Type': 'application/json' },
            method: 'PATCH',
        },
        (payload) => readData(payload, readClaim),
    );
}

/**
 * Rejects a pending claim without creating a successor.
 *
 * @param pitchId Pitch identifier.
 * @param claimId Claim being rejected.
 * @returns The rejected claim.
 */
export async function rejectClaim(pitchId: string, claimId: string): Promise<Claim> {
    return requestJson(
        `/api/pitches/${encodeURIComponent(pitchId)}/claims/${encodeURIComponent(claimId)}/reject`,
        { method: 'POST' },
        (payload) => readData(payload, readClaim),
    );
}

/**
 * Approves the reviewed claims and activates the session.
 *
 * @param sessionId Session identifier.
 * @returns The verified pitch and active session.
 */
export async function approvePitch(sessionId: string): Promise<SessionPitchMutationResponse> {
    return requestJson(
        `/api/sessions/${encodeURIComponent(sessionId)}/pitch/approve`,
        { method: 'POST' },
        readSessionPitchMutation,
    );
}

function readSessionPitchMutation(payload: unknown): SessionPitchMutationResponse {
    if (!isRecord(payload) || !isRecord(payload.data)) {
        throw invalidResponse();
    }

    return {
        pitch: readPitch(payload.data.pitch),
        session: readSession(payload.data.session),
    };
}

/**
 * Reads a response containing a single data value.
 *
 * @param payload Untrusted API response.
 * @param read Decoder for the data value.
 * @returns Validated data value.
 * @throws ApiClientError When the response shape is invalid.
 */
function readData<Result>(payload: unknown, read: (value: unknown) => Result): Result {
    if (!isRecord(payload)) {
        throw invalidResponse();
    }

    return read(payload.data);
}

/**
 * Validates a session payload at the API boundary.
 *
 * @param value Untrusted session payload.
 * @returns Validated session.
 * @throws ApiClientError When the payload is invalid.
 */
function readSession(value: unknown): Session {
    if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        !isSessionStatus(value.status) ||
        (value.pitchId !== null && typeof value.pitchId !== 'string') ||
        typeof value.activeDurationMs !== 'string' ||
        (value.startedAt !== null && typeof value.startedAt !== 'string') ||
        (value.completedAt !== null && typeof value.completedAt !== 'string') ||
        typeof value.createdAt !== 'string' ||
        typeof value.updatedAt !== 'string'
    ) {
        throw invalidResponse();
    }

    return {
        activeDurationMs: value.activeDurationMs,
        completedAt: value.completedAt,
        createdAt: value.createdAt,
        id: value.id,
        pitchId: value.pitchId,
        startedAt: value.startedAt,
        status: value.status,
        updatedAt: value.updatedAt,
    };
}

/**
 * Validates a pitch payload at the API boundary.
 *
 * @param value Untrusted pitch payload.
 * @returns Validated pitch.
 * @throws ApiClientError When the payload is invalid.
 */
function readPitch(value: unknown): Pitch {
    if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        !isPitchStatus(value.status) ||
        (value.deckAssetId !== null && typeof value.deckAssetId !== 'string') ||
        (value.textInput !== null && typeof value.textInput !== 'string') ||
        (value.fundraisingAmount !== null && typeof value.fundraisingAmount !== 'string') ||
        (value.fundraisingCurrency !== null && typeof value.fundraisingCurrency !== 'string') ||
        (value.fundraisingUse !== null && typeof value.fundraisingUse !== 'string') ||
        (value.equityPercentage !== null && typeof value.equityPercentage !== 'string') ||
        (value.valuationTerms !== null && typeof value.valuationTerms !== 'string') ||
        typeof value.createdAt !== 'string' ||
        typeof value.updatedAt !== 'string'
    ) {
        throw invalidResponse();
    }

    return {
        asset: value.asset === undefined ? undefined : readAsset(value.asset),
        createdAt: value.createdAt,
        deckAssetId: value.deckAssetId,
        equityPercentage: value.equityPercentage,
        fundraisingAmount: value.fundraisingAmount,
        fundraisingCurrency: value.fundraisingCurrency,
        fundraisingUse: value.fundraisingUse,
        id: value.id,
        status: value.status,
        textInput: value.textInput,
        updatedAt: value.updatedAt,
        valuationTerms: value.valuationTerms,
    };
}

/**
 * Validates a claim payload at the API boundary.
 *
 * @param value Untrusted claim payload.
 * @returns Validated claim.
 * @throws ApiClientError When the payload is invalid.
 */
function readClaim(value: unknown): Claim {
    if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        typeof value.pitchId !== 'string' ||
        typeof value.claimText !== 'string' ||
        !isClaimKind(value.claimKind) ||
        !isClaimConfirmationStatus(value.confirmationStatus) ||
        (value.supersededByClaimId !== null && typeof value.supersededByClaimId !== 'string') ||
        typeof value.createdAt !== 'string' ||
        typeof value.updatedAt !== 'string'
    ) {
        throw invalidResponse();
    }

    return {
        claimKind: value.claimKind,
        claimText: value.claimText,
        confirmationStatus: value.confirmationStatus,
        createdAt: value.createdAt,
        id: value.id,
        pitchId: value.pitchId,
        supersededByClaimId: value.supersededByClaimId,
        updatedAt: value.updatedAt,
    };
}

/**
 * Validates an uploaded asset payload at the API boundary.
 *
 * @param value Untrusted asset payload.
 * @returns Validated asset.
 * @throws ApiClientError When the payload is invalid.
 */
function readAsset(value: unknown): Asset {
    if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        typeof value.byteSize !== 'string' ||
        typeof value.checksum !== 'string' ||
        typeof value.mediaType !== 'string' ||
        typeof value.originalFilename !== 'string' ||
        !isAssetUploadStatus(value.uploadStatus) ||
        typeof value.createdAt !== 'string' ||
        typeof value.updatedAt !== 'string'
    ) {
        throw invalidResponse();
    }

    return {
        byteSize: value.byteSize,
        checksum: value.checksum,
        createdAt: value.createdAt,
        id: value.id,
        mediaType: value.mediaType,
        originalFilename: value.originalFilename,
        updatedAt: value.updatedAt,
        uploadStatus: value.uploadStatus,
    };
}

/**
 * Checks whether a value is a supported session status.
 *
 * @param value Untrusted status value.
 * @returns Whether the value is a session status.
 */
function isSessionStatus(value: unknown): value is Session['status'] {
    return value === 'active' || value === 'intake' || value === 'review';
}

/**
 * Checks whether a value is a supported pitch status.
 *
 * @param value Untrusted status value.
 * @returns Whether the value is a pitch status.
 */
function isPitchStatus(value: unknown): value is Pitch['status'] {
    return value === 'draft' || value === 'verified';
}

/**
 * Checks whether a value is a supported upload status.
 *
 * @param value Untrusted status value.
 * @returns Whether the value is an asset upload status.
 */
function isAssetUploadStatus(value: unknown): value is Asset['uploadStatus'] {
    return value === 'failed' || value === 'pending' || value === 'ready';
}

/** Checks whether a value is a supported claim kind. */
function isClaimKind(value: unknown): value is ClaimKind {
    return (
        value === 'business_model' ||
        value === 'customer' ||
        value === 'fundraising' ||
        value === 'market' ||
        value === 'other' ||
        value === 'problem' ||
        value === 'solution' ||
        value === 'traction'
    );
}

/** Checks whether a value is a supported claim confirmation status. */
function isClaimConfirmationStatus(value: unknown): value is ClaimConfirmationStatus {
    return value === 'confirmed' || value === 'pending' || value === 'rejected';
}

/**
 * Creates the stable client error used for malformed API responses.
 *
 * @returns Invalid-response error.
 */
function invalidResponse(): ApiClientError {
    return new ApiClientError('invalid_response', 200, 'The session response was invalid.');
}
