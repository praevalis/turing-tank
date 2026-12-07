import type { Claim } from '@/server/pitches/domain/entities';

import { EvidenceClaimNotConfirmedError } from './errors';

/** Ensures evidence is attached only to a current claim confirmed by the founder. */
export function assertClaimCanReceiveEvidence(claim: Claim): void {
    if (claim.confirmationStatus !== 'confirmed' || claim.supersededByClaimId !== null) {
        throw new EvidenceClaimNotConfirmedError();
    }
}
