export const assetUploadStatuses = ['failed', 'pending', 'ready'] as const;
export type AssetUploadStatus = (typeof assetUploadStatuses)[number];

export const pitchStatuses = ['draft', 'verified'] as const;
export type PitchStatus = (typeof pitchStatuses)[number];

export const claimKinds = [
    'business_model',
    'customer',
    'fundraising',
    'market',
    'other',
    'problem',
    'solution',
    'traction',
] as const;

export type ClaimKind = (typeof claimKinds)[number];

export const claimVerificationStatuses = ['unverified'] as const;
export type ClaimVerificationStatus = (typeof claimVerificationStatuses)[number];
