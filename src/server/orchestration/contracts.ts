import type { InvestorExecutionPhase, InvestorProposal } from '@/server/investors/execution';

export interface InvestorExecutionFailure {
    code: string;
    retryable: boolean;
}

export interface InvestorExecutionIdentity {
    inputSessionRevision: string;
    investorDefinitionId: string;
    investorKey: string;
    phase: InvestorExecutionPhase;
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
    | {
          code: string;
          retryable: boolean;
          status: 'rejected';
      };
