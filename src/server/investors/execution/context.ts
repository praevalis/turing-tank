import type { BaseCheckpointSaver } from '@langchain/langgraph';

import type { InvestorPosition } from '@/server/investors/domain/enums';
import type { ClaimKind } from '@/server/pitches/domain/enums';

export const investorExecutionPhases = ['investigation', 'questioning', 'negotiation'] as const;
export type InvestorExecutionPhase = (typeof investorExecutionPhases)[number];

export const investorEvidenceKinds = ['fact', 'estimate', 'opinion'] as const;
export type InvestorEvidenceKind = (typeof investorEvidenceKinds)[number];

export const investorEvidenceRelationshipKinds = ['supports', 'challenges', 'related'] as const;
export type InvestorEvidenceRelationshipKind = (typeof investorEvidenceRelationshipKinds)[number];

export interface InvestorPitchContext {
    fundraisingAmount: string | null;
    fundraisingCurrency: string | null;
    fundraisingUse: string | null;
    textInput: string | null;
    valuationTerms: string | null;
}

export interface InvestorClaimContext {
    id: string;
    claimKind: ClaimKind;
    claimText: string;
}

export interface InvestorPanelMemberContext {
    investorDefinitionId: string;
    investorKey: string;
    investorRevision: number;
}

export type InvestorCurrentAssessment =
    | {
          confidence: null;
          currentPosition: null;
      }
    | {
          confidence: number;
          currentPosition: InvestorPosition;
      };

export interface InvestorEvidenceSource {
    title: string;
    publisher: string;
    sourceUrl: string;
}

export interface InvestorEvidenceDetails {
    evidenceKind: InvestorEvidenceKind;
    relationshipKind: InvestorEvidenceRelationshipKind;
    source: InvestorEvidenceSource;
    statement: string;
}

export interface InvestorEvidenceContext extends InvestorEvidenceDetails {
    claimId: string;
    evidenceItemId: string;
    sessionId: string;
}

export type InvestorConversationTurn =
    | {
          actor: 'founder';
          text: string;
      }
    | {
          actor: 'investor';
          investorDefinitionId: string;
          investorKey: string;
          text: string;
      };

/** Read-only, model-safe context for one investor execution. */
export interface InvestorExecutionContext {
    currentAssessment: InvestorCurrentAssessment;
    investorKey: string;
    investorRevision: number;
    investorDefinitionId: string;
    panel: ReadonlyArray<InvestorPanelMemberContext>;
    phase: InvestorExecutionPhase;
    conversation: ReadonlyArray<InvestorConversationTurn>;
    sessionId: string;
    sessionRevision: string;
    pitch: InvestorPitchContext;
    claims: ReadonlyArray<InvestorClaimContext>;
    evidence: ReadonlyArray<InvestorEvidenceContext>;
}

export interface InvestorSubgraphOptions {
    checkpointer?: BaseCheckpointSaver | false;
    maxModelSteps: number;
    maxToolCalls: number;
    maxOutputTokens: number;
}
