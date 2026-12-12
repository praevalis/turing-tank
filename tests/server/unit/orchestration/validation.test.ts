import { describe, expect, it } from 'vitest';

import {
    type InvestorExecutionOutcome,
    validateInvestorExecutionOutcome,
} from '@/server/orchestration';
import { createInvestorContext, createInvestorProposal } from '@tests/fixtures/investors';

function createOutcome(proposal = createInvestorProposal()): InvestorExecutionOutcome {
    return {
        inputSessionRevision: '0',
        investorDefinitionId: 'investor-definition-id',
        phase: 'investigation',
        proposal,
        status: 'completed',
    };
}

describe('investor execution outcome validation', () => {
    it('accepts a completed proposal against the fresh session context', () => {
        const context = createInvestorContext();

        expect(validateInvestorExecutionOutcome(createOutcome(), context, '0')).toEqual({
            inputSessionRevision: '0',
            investorDefinitionId: 'investor-definition-id',
            phase: 'investigation',
            proposal: createInvestorProposal(),
            status: 'accepted',
        });
    });

    it.each([
        ['investor definition', { investorDefinitionId: 'different-definition-id' }],
        ['phase', { phase: 'questioning' }],
    ] as const)('rejects an outcome with a mismatched %s', (_field, mismatch) => {
        const outcome = { ...createOutcome(), ...mismatch };
        const context = createInvestorContext();

        expect(validateInvestorExecutionOutcome(outcome, context, '0')).toEqual({
            code: 'investor_execution_identity_mismatch',
            retryable: false,
            status: 'rejected',
        });
    });

    it('accepts current evidence, claim research, and a peer-targeted anchor', () => {
        const context = createInvestorContext({
            evidence: [
                {
                    claimId: 'claim-id',
                    evidenceItemId: 'evidence-item-id',
                    evidenceKind: 'fact',
                    relationshipKind: 'supports',
                    sessionId: 'session-id',
                    source: {
                        publisher: 'Example Publisher',
                        sourceUrl: 'https://example.com/source',
                        title: 'Example Source',
                    },
                    statement: 'The source supports the market claim.',
                },
            ],
        });
        const proposal = createInvestorProposal({
            assessment: {
                ...createInvestorProposal().assessment,
                supportingEvidence: [{ evidenceItemId: 'evidence-item-id' }],
            },
            interaction: {
                anchorChallenge: {
                    challenge: 'The product thesis may understate distribution risk.',
                    rationale:
                        'The panel should test the relationship between product strength and growth.',
                    targetInvestorKey: 'product-technology-and-defensibility',
                },
                followUp: null,
            },
            researchRequests: [
                {
                    claimId: 'claim-id',
                    rationale: 'The market claim is material to the assessment.',
                },
            ],
        });

        expect(validateInvestorExecutionOutcome(createOutcome(proposal), context, '0')).toEqual({
            inputSessionRevision: '0',
            investorDefinitionId: 'investor-definition-id',
            phase: 'investigation',
            proposal,
            status: 'accepted',
        });
    });

    it('rejects a proposal built from a stale session revision', () => {
        const context = createInvestorContext({ sessionRevision: '1' });

        expect(validateInvestorExecutionOutcome(createOutcome(), context, '2')).toEqual({
            code: 'investor_proposal_stale',
            retryable: true,
            status: 'rejected',
        });
    });

    it('rejects evidence that is not accepted in the current session', () => {
        const context = createInvestorContext();
        const proposal = createInvestorProposal({
            assessment: {
                ...createInvestorProposal().assessment,
                supportingEvidence: [{ evidenceItemId: 'fabricated-evidence-id' }],
            },
        });

        expect(validateInvestorExecutionOutcome(createOutcome(proposal), context, '0')).toEqual({
            code: 'investor_proposal_invalid',
            retryable: false,
            status: 'rejected',
        });
    });

    it('rejects a self-targeted anchor challenge', () => {
        const context = createInvestorContext();
        const proposal = createInvestorProposal({
            interaction: {
                anchorChallenge: {
                    challenge: 'Challenge the current market thesis.',
                    rationale: 'The assumptions need another perspective.',
                    targetInvestorKey: 'market-and-growth',
                },
                followUp: null,
            },
        });

        expect(validateInvestorExecutionOutcome(createOutcome(proposal), context, '0')).toEqual({
            code: 'investor_proposal_invalid',
            retryable: false,
            status: 'rejected',
        });
    });

    it('preserves safe failed execution outcomes without accepting a proposal', () => {
        const context = createInvestorContext();
        const outcome: InvestorExecutionOutcome = {
            failure: { code: 'investor_model_steps_limit_exceeded', retryable: true },
            inputSessionRevision: '0',
            investorDefinitionId: 'investor-definition-id',
            phase: 'investigation',
            status: 'failed',
        };

        expect(validateInvestorExecutionOutcome(outcome, context, '0')).toEqual({
            failure: { code: 'investor_model_steps_limit_exceeded', retryable: true },
            status: 'failed',
        });
    });
});
