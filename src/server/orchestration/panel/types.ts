import type { InvestorAnchorChallenge, InvestorFollowUp } from '@/server/investors/execution';

/** An interaction selected for presentation and the panelist responsible for it. */
export interface PanelTurn {
    investorDefinitionId: string;
    interaction: InvestorFollowUp | (InvestorAnchorChallenge & { type: 'anchor_challenge' });
}
