import { z } from 'zod';

import type { Claim } from '@/server/pitches/domain/entities';

export const claimCorrectionRequestSchema = z.object({
    claimText: z.string().trim().min(1).max(2_000),
});

export interface ClaimResponse {
    id: string;
    claimKind: Claim['claimKind'];
    claimText: string;
    pitchId: string;
    confirmationStatus: Claim['confirmationStatus'];
    supersededByClaimId: string | null;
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
        supersededByClaimId: claim.supersededByClaimId,
        createdAt: claim.createdAt.toISOString(),
        updatedAt: claim.updatedAt.toISOString(),
    };
}
