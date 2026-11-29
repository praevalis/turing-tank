import type { Generated } from 'kysely';

import type {
    AssetUploadStatus,
    ClaimKind,
    ClaimVerificationStatus,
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
    fundraising_amount: string;
    fundraising_currency: string;
    fundraising_use: string;
    equity_percentage: string | null;
    status: PitchStatus;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
    valuation_terms: string | null;
}

export interface ClaimsTable {
    id: string;
    pitch_id: string;
    claim_text: string;
    claim_kind: ClaimKind;
    verification_status: ClaimVerificationStatus;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
}
