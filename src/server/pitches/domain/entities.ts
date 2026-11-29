import type { AssetUploadStatus, ClaimKind, ClaimVerificationStatus } from './enums';

export interface Pitch {
    id: string;
    userId: string;
    deckAssetId: string | null;
    textInput: string | null;
    fundraisingAmount: string;
    fundraisingCurrency: string;
    fundraisingUse: string;
    createdAt: Date;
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
    verificationStatus: ClaimVerificationStatus;
    createdAt: Date;
    updatedAt: Date;
}

export interface NewPitch {
    userId: string;
    textInput: string | null;
    fundraisingAmount: string;
    fundraisingCurrency: string;
    fundraisingUse: string;
    deckAsset?: NewAsset;
}

export interface NewAsset {
    storageProvider: string;
    storageKey: string;
    originalFilename: string;
    mediaType: string;
    byteSize: bigint;
    checksum: string;
}

export interface NewClaim {
    pitchId: string;
    claimText: string;
    claimKind: ClaimKind;
}
