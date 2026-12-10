import { describe, expect, it } from 'vitest';

import { EvidenceClaimNotConfirmedError } from '@/server/evidence/domain/errors';
import { ResearchUnavailableError } from '@/server/evidence/research/errors';
import { researchClaim } from '@/server/investors/tools';
import {
    createEvidenceRecord,
    createEvidenceService,
    createResearchResult,
    investorResearchScope,
} from '@tests/fixtures/investors';

describe('research claim tool', () => {
    it('invokes EvidenceService with trusted session context and returns accepted evidence', async () => {
        const evidenceService = createEvidenceService({
            evidence: [createEvidenceRecord()],
            status: 'reused',
        });
        const result = await researchClaim('claim-id', 'session-id', {
            evidenceService,
            researchScope: investorResearchScope,
            userId: 'user-id',
        });

        expect(evidenceService.researchClaim).toHaveBeenCalledWith(
            'user-id',
            'session-id',
            'claim-id',
            investorResearchScope,
        );
        expect(result).toEqual({
            claimId: 'claim-id',
            evidence: [
                {
                    evidenceKind: 'fact',
                    referenceId: 'accepted:evidence-item-id',
                    relationshipKind: 'supports',
                    source: {
                        publisher: 'Example Publisher',
                        sourceUrl: 'https://example.com/source',
                        title: 'Example Source',
                    },
                    statement: 'The source reports a relevant market measurement.',
                },
            ],
            references: [
                {
                    claimId: 'claim-id',
                    referenceId: 'accepted:evidence-item-id',
                },
            ],
            status: 'reused',
        });
    });

    it('returns bounded transient candidates when the service researches the claim', async () => {
        const evidenceService = createEvidenceService({
            result: createResearchResult(),
            status: 'researched',
        });
        const result = await researchClaim('claim-id', 'session-id', {
            evidenceService,
            researchScope: investorResearchScope,
            userId: 'user-id',
        });

        expect(result).toEqual({
            candidates: [
                {
                    content: 'The source reports a relevant market measurement.',
                    referenceId: 'candidate:claim-id:0',
                    source: {
                        publisher: 'Example Publisher',
                        sourceUrl: 'https://example.com/candidate',
                        title: 'Candidate Source',
                    },
                },
            ],
            claimId: 'claim-id',
            references: [
                {
                    claimId: 'claim-id',
                    referenceId: 'candidate:claim-id:0',
                },
            ],
            status: 'researched',
        });
    });

    it('returns stable rejected results for claim state failures', async () => {
        const evidenceService = createEvidenceService({ evidence: [], status: 'reused' });
        evidenceService.researchClaim.mockRejectedValue(new EvidenceClaimNotConfirmedError());
        const result = await researchClaim('claim-id', 'session-id', {
            evidenceService,
            researchScope: investorResearchScope,
            userId: 'user-id',
        });

        expect(result).toEqual({
            claimId: 'claim-id',
            code: 'evidence_claim_not_confirmed',
            message: 'Evidence can only be accepted for a current confirmed claim.',
            references: [],
            retryable: false,
            status: 'rejected',
        });
    });

    it('returns an explicit unavailable result for temporary research failure', async () => {
        const evidenceService = createEvidenceService({ evidence: [], status: 'reused' });
        evidenceService.researchClaim.mockRejectedValue(new ResearchUnavailableError([]));
        const result = await researchClaim('claim-id', 'session-id', {
            evidenceService,
            researchScope: investorResearchScope,
            userId: 'user-id',
        });

        expect(result).toEqual({
            claimId: 'claim-id',
            code: 'research_unavailable',
            message: 'Research is temporarily unavailable. Please retry.',
            references: [],
            retryable: true,
            status: 'unavailable',
        });
    });
});
