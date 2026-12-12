import type {
    InvestorExecutionContext,
    InvestorExecutionPhase,
    InvestorProposal,
} from '@/server/investors/execution';

/** Model-safe inputs at the application revision of a pinned session execution. */
export interface SessionOrchestrationSnapshot extends Pick<
    InvestorExecutionContext,
    'sessionRevision' | 'pitch' | 'claims' | 'conversation' | 'panel'
> {
    /** Stable top-level graph thread used across commands for one live session. */
    checkpointThreadId?: string;
    executionId: string;
    sessionId: string;
}

export interface InvestorExecutionFailure {
    code: string;
    retryable: boolean;
}

export interface InvestorExecutionIdentity {
    investorDefinitionId: string;
    phase: InvestorExecutionPhase;
    /** Revision actually inspected by the investor, retained for stale-result checks. */
    inputSessionRevision: string;
}

export type InvestorExecutionOutcome =
    | (InvestorExecutionIdentity & {
          proposal: InvestorProposal;
          status: 'completed';
      })
    | (InvestorExecutionIdentity & {
          failure: InvestorExecutionFailure;
          status: 'failed';
      });

export interface AcceptedInvestorProposal extends InvestorExecutionIdentity {
    proposal: InvestorProposal;
    status: 'accepted';
}

export type InvestorProposalValidationResult =
    | AcceptedInvestorProposal
    | {
          failure: InvestorExecutionFailure;
          status: 'failed';
      }
    | (InvestorExecutionFailure & { status: 'rejected' });
