import { describe, expect, it } from 'vitest';

import type { InvestorAnchorChallenge, InvestorProposal } from '@/server/investors/execution';
import { PanelTurnBuilder } from '@/server/orchestration';
import { createInvestorProposal } from '@tests/fixtures/investors';

const panel = [
    {
        investorDefinitionId: 'market-id',
        investorKey: 'market-and-growth',
        investorRevision: 1,
    },
    {
        investorDefinitionId: 'product-id',
        investorKey: 'product-technology-and-defensibility',
        investorRevision: 1,
    },
    {
        investorDefinitionId: 'capital-id',
        investorKey: 'capital-and-execution',
        investorRevision: 1,
    },
] as const;

const anchorChallenge = {
    challenge: 'The panel should test this assumption.',
    rationale: 'The assumption connects two investor concerns.',
    targetInvestorKey: 'product-technology-and-defensibility',
};

function createProposal(
    confidence: number,
    anchor: InvestorAnchorChallenge | null = null,
): InvestorProposal {
    const proposal = createInvestorProposal();
    return {
        ...proposal,
        assessment: { ...proposal.assessment, confidence, currentPosition: 'interested' },
        interaction: {
            anchorChallenge: anchor,
            followUp: { type: 'ask_founder', question: 'What supports this claim?' },
        },
    };
}

describe('PanelTurnBuilder', () => {
    const builder = new PanelTurnBuilder();

    it('uses pinned panel order for the first questioning round', () => {
        const proposals: Record<string, InvestorProposal> = {
            'capital-id': createProposal(0.9),
            'market-id': createProposal(0.2),
            'product-id': createProposal(0.4),
        };

        const turns = builder.buildTurns(panel, (id) => proposals[id], 0);
        expect(turns.map(({ investorDefinitionId }) => investorDefinitionId)).toEqual([
            'market-id',
            'product-id',
            'capital-id',
        ]);
    });

    it('orders higher confidence first after the opening round and breaks ties by panel order', () => {
        const proposals: Record<string, InvestorProposal> = {
            'capital-id': createProposal(0.8),
            'market-id': createProposal(0.8),
            'product-id': createProposal(0.4),
        };

        const turns = builder.buildTurns(panel, (id) => proposals[id], 1);
        expect(turns.map(({ investorDefinitionId }) => investorDefinitionId)).toEqual([
            'market-id',
            'capital-id',
            'product-id',
        ]);
    });

    it('removes investors without a follow-up and investors who have made a decision', () => {
        const product = createProposal(0.6);
        const capital = createProposal(0.9);
        const proposals: Record<string, InvestorProposal> = {
            'market-id': createProposal(0.4),
            'product-id': {
                ...product,
                interaction: { anchorChallenge: null, followUp: null },
            },
            'capital-id': {
                ...capital,
                assessment: { ...capital.assessment, currentPosition: 'offer' },
            },
        };

        const turns = builder.buildTurns(panel, (id) => proposals[id], 1);
        expect(turns.map(({ investorDefinitionId }) => investorDefinitionId)).toEqual([
            'market-id',
        ]);
    });

    it('selects an anchor deterministically by confidence and panel order', () => {
        const proposals: Record<string, InvestorProposal> = {
            'capital-id': createProposal(0.8, anchorChallenge),
            'market-id': createProposal(0.8, anchorChallenge),
            'product-id': createProposal(0.6, anchorChallenge),
        };

        const [first, ...followUps] = builder.buildTurns(panel, (id) => proposals[id], 0);
        expect(first).toEqual({
            investorDefinitionId: 'market-id',
            interaction: { ...anchorChallenge, type: 'anchor_challenge' },
        });
        expect(followUps.map(({ investorDefinitionId }) => investorDefinitionId)).toEqual([
            'product-id',
            'capital-id',
        ]);
    });
});
