import type { AssetUploadStatus, ClaimConfirmationStatus, ClaimKind, PitchStatus } from './enums';

export interface Pitch {
    id: string;
    userId: string;
    deckAssetId: string | null;
    textInput: string | null;
    fundraisingAmount: string | null;
    fundraisingCurrency: string | null;
    fundraisingUse: string | null;
    equityPercentage: string | null;
    status: PitchStatus;
    valuationTerms: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface Asset {
    id: string;
    storageProvider: string;
    storageKey: string;
    originalFilename: string;
    mediaType: string;
    byteSize: bigint;
    checksum: string;
    uploadStatus: AssetUploadStatus;
    createdAt: Date;
    updatedAt: Date;
}

export interface Claim {
    id: string;
    pitchId: string;
    claimText: string;
    claimKind: ClaimKind;
    confirmationStatus: ClaimConfirmationStatus;
    supersededByClaimId: string | null;
    createdAt: Date;
    updatedAt: Date;
}
