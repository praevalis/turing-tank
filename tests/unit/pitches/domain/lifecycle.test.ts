import { describe, expect, it } from 'vitest';

import {
    AssetUploadStateConflictError,
    PitchStateConflictError,
} from '@/server/pitches/domain/errors';
import {
    assertAssetUploadTransition,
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
});
