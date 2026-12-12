import type { InvestorPanelMemberContext, InvestorProposal } from '@/server/investors/execution';

import type { PanelTurn } from './types';

/** Builds panel turns in presentation order and selects the opening anchor. */
export class PanelTurnBuilder {
    public constructor(
        private readonly confidenceOrder: 'ascending' | 'descending' = 'descending',
    ) {}

    /**
     * Builds presentation-ready turns from the latest successful proposals.
     * @param panel Pinned panel in canonical order.
     * @param proposalFor Looks up an investor's latest successful proposal.
     * @param round Zero-based questioning round.
     * @returns Investor interactions in presentation order.
     */
    public buildTurns(
        panel: ReadonlyArray<InvestorPanelMemberContext>,
        proposalFor: (investorDefinitionId: string) => InvestorProposal | undefined,
        round: number,
    ): ReadonlyArray<PanelTurn> {
        const anchor = round === 0 ? this.selectAnchor(panel, proposalFor) : null;
        const candidates = panel.flatMap(({ investorDefinitionId }) => {
            const proposal = proposalFor(investorDefinitionId);
            if (
                proposal?.assessment.currentPosition !== 'interested' ||
                proposal.interaction.followUp === null ||
                investorDefinitionId === anchor?.investorDefinitionId
            ) {
                return [];
            }

            const turn: PanelTurn = {
                investorDefinitionId,
                interaction: proposal.interaction.followUp,
            };
            return [{ turn, confidence: proposal.assessment.confidence }];
        });

        if (round > 0) {
            const direction = this.confidenceOrder === 'descending' ? -1 : 1;
            // Stable sorting retains pinned panel order when confidence ties.
            candidates.sort((left, right) => direction * (left.confidence - right.confidence));
        }

        const turns = candidates.map(({ turn }) => turn);
        return anchor === null ? turns : [anchor, ...turns];
    }

    /** Selects the opening anchor, using the pinned panel order to break confidence ties. */
    private selectAnchor(
        panel: ReadonlyArray<InvestorPanelMemberContext>,
        proposalFor: (investorDefinitionId: string) => InvestorProposal | undefined,
    ): PanelTurn | null {
        let selected: PanelTurn | null = null;
        let confidence = -Infinity;

        for (const { investorDefinitionId } of panel) {
            const proposal = proposalFor(investorDefinitionId);
            if (
                proposal?.assessment.currentPosition !== 'interested' ||
                proposal.interaction.anchorChallenge === null ||
                proposal.assessment.confidence <= confidence
            ) {
                continue;
            }

            const challenge = proposal.interaction.anchorChallenge;
            confidence = proposal.assessment.confidence;
            selected = {
                investorDefinitionId,
                interaction: { ...challenge, type: 'anchor_challenge' },
            };
        }

        return selected;
    }
}
