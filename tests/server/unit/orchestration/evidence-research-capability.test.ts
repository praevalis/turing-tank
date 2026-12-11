import { describe, expect, it } from 'vitest';

import { EvidenceResearchCapability } from '@/server/orchestration';
import {
    createEvidenceRecord,
    createEvidenceService,
    createResearchResult,
    investorResearchScope,
} from '@tests/fixtures/investors';

describe('evidence research capability', () => {
    it('projects accepted evidence into the investor-safe capability result', async () => {
        const evidenceService = createEvidenceService({
            evidence: [createEvidenceRecord()],
            status: 'reused',
        });
        const capability = new EvidenceResearchCapability({
            evidenceService,
            researchScope: investorResearchScope,
        });

        await expect(
            capability.researchClaim('user-id', 'session-id', 'claim-id'),
        ).resolves.toEqual({
            claimId: 'claim-id',
            evidence: [
                {
                    evidenceItemId: 'evidence-item-id',
                    evidenceKind: 'fact',
                    relationshipKind: 'supports',
                    source: {
                        publisher: 'Example Publisher',
                        sourceUrl: 'https://example.com/source',
                        title: 'Example Source',
                    },
                    statement: 'The source reports a relevant market measurement.',
                },
            ],
            status: 'reused',
        });
    });

    it('passes the configured bounded scope and projects transient candidates', async () => {
        const evidenceService = createEvidenceService({
            result: createResearchResult(),
            status: 'researched',
        });
        const capability = new EvidenceResearchCapability({
            evidenceService,
            researchScope: investorResearchScope,
        });

        await expect(
            capability.researchClaim('user-id', 'session-id', 'claim-id'),
        ).resolves.toEqual({
            candidates: [
                {
                    content: 'The source reports a relevant market measurement.',
                    source: {
                        publisher: 'Example Publisher',
                        sourceUrl: 'https://example.com/candidate',
                        title: 'Candidate Source',
                    },
                },
            ],
            claimId: 'claim-id',
            status: 'researched',
        });
        expect(evidenceService.researchClaim).toHaveBeenCalledWith(
            'user-id',
            'session-id',
            'claim-id',
            investorResearchScope,
        );
    });
});
