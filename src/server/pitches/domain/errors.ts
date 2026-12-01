import { TuringError } from '@/server/platform/errors';

export class AssetAlreadyRegisteredError extends TuringError {
    public constructor() {
        super(
            'asset_already_registered',
            'The deck asset storage location is already registered.',
            { kind: 'state_conflict' },
        );
    }
}

export class AssetUploadStateConflictError extends TuringError {
    public constructor() {
        super('asset_upload_state_conflict', 'The deck asset upload is in an invalid state.', {
            kind: 'state_conflict',
        });
    }
}

export class DeckMetadataMismatchError extends TuringError {
    public constructor() {
        super('deck_metadata_mismatch', 'Stored deck metadata did not match the uploaded file.', {
            kind: 'state_conflict',
        });
    }
}

export class DeckTextEmptyError extends TuringError {
    public constructor() {
        super('deck_text_empty', 'The deck did not contain readable text.', {
            kind: 'invalid_input',
        });
    }
}

export class DeckTextExtractionError extends TuringError {
    public constructor(cause?: unknown) {
        super('deck_text_extraction_failed', 'The deck could not be read.', {
            cause,
            kind: 'invalid_input',
        });
    }
}

export class UnsupportedDeckMediaTypeError extends TuringError {
    public constructor() {
        super('deck_media_type_unsupported', 'The deck media type is not supported.', {
            kind: 'invalid_input',
        });
    }
}

export class PitchStateConflictError extends TuringError {
    public constructor() {
        super('pitch_state_conflict', 'The pitch cannot be changed in its current state.', {
            kind: 'state_conflict',
        });
    }
}

export class PitchIncompleteError extends TuringError {
    public constructor() {
        super('pitch_incomplete', 'The pitch does not contain all required intake information.', {
            kind: 'state_conflict',
        });
    }
}

export class PitchNotFoundError extends TuringError {
    public constructor() {
        super('pitch_not_found', 'The pitch could not be found.', {
            kind: 'missing_resource',
        });
    }
}
