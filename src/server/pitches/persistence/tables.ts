import type { Generated } from 'kysely';

import type {
    AssetUploadStatus,
    ClaimConfirmationStatus,
    ClaimKind,
    PitchStatus,
} from '../domain/enums';

export interface AssetsTable {
    id: string;
    storage_provider: string;
    storage_key: string;
    original_filename: string;
    media_type: string;
    byte_size: string;
    checksum: string;
    upload_status: AssetUploadStatus;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
}

export interface PitchesTable {
    id: string;
    user_id: string;
    deck_asset_id: string | null;
    text_input: string | null;
    fundraising_amount: string | null;
    fundraising_currency: string | null;
    fundraising_use: string | null;
    equity_percentage: string | null;
    valuation_terms: string | null;
    status: PitchStatus;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
}

export interface ClaimsTable {
    id: string;
    pitch_id: string;
    claim_text: string;
    claim_kind: ClaimKind;
    confirmation_status: ClaimConfirmationStatus;
    superseded_by_claim_id: string | null;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
}
