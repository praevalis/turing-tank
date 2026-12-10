import type { BaseCheckpointSaver } from '@langchain/langgraph';

import type { EvidenceKind, EvidenceRelationshipKind } from '@/server/evidence/domain/enums';
import type { ClaimKind } from '@/server/pitches/domain/enums';

export const investorExecutionPhases = ['investigation', 'questioning', 'negotiation'] as const;
export type InvestorExecutionPhase = (typeof investorExecutionPhases)[number];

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

export interface InvestorEvidenceSource {
    title: string;
    publisher: string;
    sourceUrl: string;
}

export interface InvestorEvidenceContext {
    claimId: string;
    evidenceItemId: string;
    evidenceKind: EvidenceKind;
    relationshipKind: EvidenceRelationshipKind;
    source: InvestorEvidenceSource;
    statement: string;
}

export interface InvestorConversationTurn {
    actor: 'founder' | 'investor';
    text: string;
}

/** Read-only, model-safe context for one investor execution. */
export interface InvestorExecutionContext {
    investorKey: string;
    investorRevision: number;
    investorDefinitionId: string;
    phase: InvestorExecutionPhase;
    conversation: ReadonlyArray<InvestorConversationTurn>;
    sessionId: string;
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
