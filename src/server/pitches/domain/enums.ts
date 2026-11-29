export type AssetUploadStatus = 'failed' | 'pending' | 'ready';

export type PitchStatus = 'draft' | 'verified';

export type ClaimKind =
    | 'business_model'
    | 'customer'
    | 'fundraising'
    | 'market'
    | 'other'
    | 'problem'
    | 'solution'
    | 'traction';

export type ClaimVerificationStatus = 'unverified';
