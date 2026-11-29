import { z } from 'zod';

import type { Claim } from '@/server/pitches/domain/entities';
import { claimKinds } from '@/server/pitches/domain/enums';

export const createClaimRequestSchema = z.object({
    claimKind: z.enum(claimKinds),
    claimText: z.string().trim().min(1).max(10_000),
});

export interface ClaimResponse {
    claimKind: Claim['claimKind'];
    claimText: string;
    createdAt: string;
    id: string;
    pitchId: string;
    updatedAt: string;
    verificationStatus: Claim['verificationStatus'];
}

/** Converts a domain claim into the claims API response shape. */
export function toClaimResponse(claim: Claim): ClaimResponse {
    return {
        claimKind: claim.claimKind,
        claimText: claim.claimText,
        createdAt: claim.createdAt.toISOString(),
        id: claim.id,
        pitchId: claim.pitchId,
        updatedAt: claim.updatedAt.toISOString(),
        verificationStatus: claim.verificationStatus,
    };
}
