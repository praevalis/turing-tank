import { Annotation } from '@langchain/langgraph';

import type {
    InvestorConversationTurn,
    InvestorEvidenceContext,
    InvestorProposal,
} from '@/server/investors/execution';

import type { InvestorExecutionOutcome, SessionOrchestrationSnapshot } from '../execution/types';
import type { PanelTurn } from '../panel/types';

export type SessionGraphPhase =
    'investigation' | 'questioning' | 'resolution' | 'completed' | 'failed';

export type SessionGraphResolution =
    | { reason: 'all_pass' }
    | {
          reason: 'time_expired';
          pendingFinalDecisionInvestorIds: ReadonlyArray<string>;
      };

type CheckpointInvestorOutcome =
    | Extract<InvestorExecutionOutcome, { status: 'completed' }>
    | (Extract<InvestorExecutionOutcome, { status: 'failed' }> & {
          lastSuccessfulProposal?: InvestorProposal;
      });

export type SessionGraphInput =
    | { command?: 'start'; context: SessionOrchestrationSnapshot }
    | { command: 'retry'; context?: SessionOrchestrationSnapshot }
    | {
          command: 'founder_response';
          context?: SessionOrchestrationSnapshot;
          founderResponse: string;
          respondingInvestorDefinitionId: string;
      }
    | {
          command: 'timeout';
          context?: SessionOrchestrationSnapshot;
          /** Panelists whose decisions the application has already presented. */
          presentedDecisionInvestorIds: ReadonlyArray<string>;
      };

interface FounderResponse {
    investorDefinitionId: string;
    text: string;
}

/** Creates a checkpoint value whose latest update replaces its prior value. */
function replaceValue<Value>(initial: () => Value) {
    return Annotation<Value>({
        default: initial,
        reducer: (_current, update) => update,
    });
}

export const sessionOrchestrationState = Annotation.Root({
    activeTurn: replaceValue<PanelTurn | null>(() => null),
    command: replaceValue<NonNullable<SessionGraphInput['command']>>(() => 'start'),
    conversation: replaceValue<ReadonlyArray<InvestorConversationTurn>>(() => []),
    evidence: replaceValue<ReadonlyArray<InvestorEvidenceContext>>(() => []),
    outcomes: Annotation<Record<string, CheckpointInvestorOutcome>>({
        default: () => ({}),
        reducer: (current, update) => ({ ...current, ...update }),
    }),
    // Retain an accepted response across retries even if a later command is rejected.
    pendingResponse: replaceValue<FounderResponse | null>(() => null),
    pendingTurns: replaceValue<ReadonlyArray<PanelTurn>>(() => []),
    researchClaimIds: replaceValue<ReadonlyArray<string>>(() => []),
    phase: replaceValue<SessionGraphPhase>(() => 'investigation'),
    presentedDecisionInvestorIds: replaceValue<ReadonlyArray<string> | null>(() => null),
    requestResponse: replaceValue<FounderResponse | null>(() => null),
    requestSnapshot: replaceValue<SessionOrchestrationSnapshot | null>(() => null),
    questioningRound: replaceValue(() => 0),
    resolution: replaceValue<SessionGraphResolution | null>(() => null),
    snapshot: replaceValue<SessionOrchestrationSnapshot | null>(() => null),
});

export type SessionOrchestrationGraphState = typeof sessionOrchestrationState.State;
export type SessionOrchestrationGraphUpdate = typeof sessionOrchestrationState.Update;
