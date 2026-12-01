import type { Pitch } from './entities';
import type { AssetUploadStatus, PitchStatus } from './enums';
import {
    AssetUploadStateConflictError,
    PitchIncompleteError,
    PitchStateConflictError,
} from './errors';

/**
 * Checks whether a pitch can move to a new lifecycle state.
 *
 * @param current Current pitch state.
 * @param next Requested pitch state.
 * @throws {PitchStateConflictError} When the transition is not allowed.
 */
export function assertPitchTransition(current: PitchStatus, next: PitchStatus): void {
    if (current === next && current === 'draft') {
        return;
    }

    if (current === 'draft' && next === 'verified') {
        return;
    }

    throw new PitchStateConflictError();
}

/**
 * Checks whether a draft contains the fields required before verification.
 *
 * @param pitch Draft pitch to validate.
 * @throws {PitchIncompleteError} When input or fundraising information is missing.
 */
export function assertPitchReadyForVerification(
    pitch: Pick<
        Pitch,
        'textInput' | 'deckAssetId' | 'fundraisingAmount' | 'fundraisingCurrency' | 'fundraisingUse'
    >,
): void {
    if (
        (pitch.textInput === null && pitch.deckAssetId === null) ||
        pitch.fundraisingAmount === null ||
        pitch.fundraisingCurrency === null ||
        pitch.fundraisingUse === null
    ) {
        throw new PitchIncompleteError();
    }
}

/**
 * Checks whether an asset upload can move to a new lifecycle state.
 *
 * @param current Current upload state.
 * @param next Requested upload state.
 * @throws {AssetUploadStateConflictError} When the transition is not allowed.
 */
export function assertAssetUploadTransition(
    current: AssetUploadStatus,
    next: AssetUploadStatus,
): void {
    if (current === next) {
        return;
    }

    if (current !== 'pending' || (next !== 'failed' && next !== 'ready')) {
        throw new AssetUploadStateConflictError();
    }
}
