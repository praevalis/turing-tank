import type { Claim } from '@/server/pitches/domain/entities';

export interface ClaimResponse {
    id: string;
    claimKind: Claim['claimKind'];
    claimText: string;
    pitchId: string;
    confirmationStatus: Claim['confirmationStatus'];
    createdAt: string;
    updatedAt: string;
}

/** Converts a domain claim into the claims API response shape. */
export function toClaimResponse(claim: Claim): ClaimResponse {
    return {
        id: claim.id,
        pitchId: claim.pitchId,
        claimKind: claim.claimKind,
        claimText: claim.claimText,
        confirmationStatus: claim.confirmationStatus,
        createdAt: claim.createdAt.toISOString(),
        updatedAt: claim.updatedAt.toISOString(),
    };
}
