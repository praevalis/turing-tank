import { describe, expect, it } from 'vitest';

import {
    AssetUploadStateConflictError,
    PitchIncompleteError,
    PitchStateConflictError,
} from '@/server/pitches/domain/errors';
import {
    assertAssetUploadTransition,
    assertPitchReadyForVerification,
    assertPitchTransition,
} from '@/server/pitches/domain/lifecycle';

describe('pitch asset lifecycle rules', () => {
    it('allows an upload to complete or fail once', () => {
        expect(() => assertAssetUploadTransition('pending', 'ready')).not.toThrow();
        expect(() => assertAssetUploadTransition('pending', 'failed')).not.toThrow();
        expect(() => assertAssetUploadTransition('ready', 'failed')).toThrow(
            AssetUploadStateConflictError,
        );
    });

    it('allows a draft pitch to be verified once', () => {
        expect(() => assertPitchTransition('draft', 'draft')).not.toThrow();
        expect(() => assertPitchTransition('draft', 'verified')).not.toThrow();
        expect(() => assertPitchTransition('verified', 'draft')).toThrow(PitchStateConflictError);
    });

    it('rejects verification until a draft has complete intake information', () => {
        expect(() =>
            assertPitchReadyForVerification({
                deckAssetId: null,
                fundraisingAmount: null,
                fundraisingCurrency: null,
                fundraisingUse: null,
                textInput: 'Founder-provided pitch.',
            }),
        ).toThrow(PitchIncompleteError);
    });
});
