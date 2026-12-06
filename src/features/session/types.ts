export type SessionStatus = 'active' | 'intake' | 'review';
export type PitchStatus = 'draft' | 'verified';
export type AssetUploadStatus = 'failed' | 'pending' | 'ready';
export type ClaimKind =
    | 'business_model'
    | 'customer'
    | 'fundraising'
    | 'market'
    | 'other'
    | 'problem'
    | 'solution'
    | 'traction';
export type ClaimConfirmationStatus = 'confirmed' | 'pending' | 'rejected';

export interface Session {
    id: string;
    pitchId: string | null;
    status: SessionStatus;
    startedAt: string | null;
    completedAt: string | null;
    activeDurationMs: string;
    createdAt: string;
    updatedAt: string;
}

export interface Asset {
    id: string;
    byteSize: string;
    checksum: string;
    mediaType: string;
    originalFilename: string;
    uploadStatus: AssetUploadStatus;
    createdAt: string;
    updatedAt: string;
}

export interface Pitch {
    id: string;
    asset?: Asset;
    deckAssetId: string | null;
    textInput: string | null;
    fundraisingAmount: string | null;
    fundraisingCurrency: string | null;
    fundraisingUse: string | null;
    status: PitchStatus;
    equityPercentage: string | null;
    valuationTerms: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface Claim {
    id: string;
    pitchId: string;
    claimText: string;
    claimKind: ClaimKind;
    confirmationStatus: ClaimConfirmationStatus;
    supersededByClaimId: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface SessionPitchResponse {
    pitch: Pitch | null;
    session: Session;
}

export interface SessionPitchMutationResponse {
    pitch: Pitch;
    session: Session;
}

export interface PitchUpdates {
    equityPercentage?: string | null;
    fundraisingAmount?: string | null;
    fundraisingCurrency?: string | null;
    fundraisingUse?: string | null;
    textInput?: string | null;
    valuationTerms?: string | null;
}
