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

export const claimConfirmationStatuses = ['confirmed', 'pending', 'rejected'] as const;
export type ClaimConfirmationStatus = (typeof claimConfirmationStatuses)[number];
