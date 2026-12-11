import { describe, expect, it } from 'vitest';

import { InvestorProposalInvalidError, parseInvestorProposal } from '@/server/investors/execution';
import { createInvestorProposal } from '@tests/fixtures/investors';

function createProposal() {
    return createInvestorProposal({
        assessment: {
            confidence: 0.72,
            currentPosition: 'interested' as const,
            rationale: 'The evidence supports a cautious positive assessment.',
            summary: 'Demand is promising but not yet repeatable.',
            supportingEvidence: [{ evidenceItemId: 'evidence-item-id' }],
        },
        interaction: {
            anchorChallenge: {
                challenge:
                    'The distribution assumption may be more optimistic than the evidence supports.',
                rationale:
                    'The panel needs to test the path from early demand to repeatable growth.',
            },
            followUp: {
                action: 'provide_metric' as const,
                instruction:
                    'Provide the latest cohort retention metric and its measurement window.',
                type: 'request_founder_action' as const,
            },
        },
        researchRequests: [
            {
                claimId: 'claim-id',
                rationale: 'The market-size claim is material to the current assessment.',
            },
        ],
    });
}

describe('investor proposal contract', () => {
    it('parses the composed assessment, interaction, and research contract', () => {
        expect(parseInvestorProposal(createProposal())).toEqual(createProposal());
    });

    it('rejects confidence outside the normalized range', () => {
        const proposal = createProposal();
        proposal.assessment.confidence = 1.1;

        expect(() => parseInvestorProposal(proposal)).toThrowError(
            expect.objectContaining({
                code: 'investor_proposal_invalid',
            }) satisfies Partial<InvestorProposalInvalidError>,
        );
    });

    it('rejects more than the bounded number of research requests', () => {
        const proposal = createProposal();
        proposal.researchRequests = [
            { claimId: 'claim-1', rationale: 'Material claim.' },
            { claimId: 'claim-2', rationale: 'Material claim.' },
            { claimId: 'claim-3', rationale: 'Material claim.' },
            { claimId: 'claim-4', rationale: 'Material claim.' },
        ];

        expect(() => parseInvestorProposal(proposal)).toThrowError(
            expect.objectContaining({
                code: 'investor_proposal_invalid',
            }) satisfies Partial<InvestorProposalInvalidError>,
        );
    });
});
