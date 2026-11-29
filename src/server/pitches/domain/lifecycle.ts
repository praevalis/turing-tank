import type { AssetUploadStatus, PitchStatus } from './enums';
import { AssetUploadStateConflictError, PitchStateConflictError } from './errors';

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
