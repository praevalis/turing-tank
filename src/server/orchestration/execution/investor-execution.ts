import type {
    InvestorConversationTurn,
    InvestorCurrentAssessment,
    InvestorExecutionContext,
    InvestorExecutionPhase,
    InvestorPanelMemberContext,
    InvestorSubgraph,
} from '@/server/investors/execution';
import { TuringError } from '@/server/platform/errors';

import { SessionGraphInputError } from '../errors';

import type {
    InvestorExecutionIdentity,
    InvestorExecutionOutcome,
    SessionOrchestrationSnapshot,
} from './types';
import { assertProposalReferencesContext } from './validation';

export type SessionInvestorExecutor = Pick<InvestorSubgraph, 'run'>;

/** Builds investor execution inputs and translates proposals into validated outcomes. */
export class SessionInvestorExecution {
    public constructor(private readonly investors: ReadonlyMap<string, SessionInvestorExecutor>) {}

    /**
     * Executes one pinned investor with an isolated checkpoint namespace.
     * @param input Session snapshot, investor, assessment, conversation, and phase.
     * @param userId Authenticated user who owns the execution.
     * @returns A proposal or an explicit execution failure.
     * @throws SessionGraphInputError If the questioning executor is missing.
     */
    public async run(
        input: {
            snapshot: SessionOrchestrationSnapshot;
            member: InvestorPanelMemberContext;
            currentAssessment?: InvestorCurrentAssessment;
            conversation: ReadonlyArray<InvestorConversationTurn>;
            evidence: InvestorExecutionContext['evidence'];
            phase: Extract<InvestorExecutionPhase, 'investigation' | 'questioning'>;
        },
        userId: string,
    ): Promise<InvestorExecutionOutcome> {
        const { snapshot, member, conversation, phase } = input;
        const identity: InvestorExecutionIdentity = {
            inputSessionRevision: snapshot.sessionRevision,
            investorDefinitionId: member.investorDefinitionId,
            phase,
        };
        const executor = this.investors.get(member.investorKey);
        if (executor === undefined) {
            if (phase === 'questioning') {
                throw new SessionGraphInputError();
            }
            return {
                ...identity,
                failure: { code: 'investor_executor_missing', retryable: false },
                status: 'failed',
            };
        }

        const context: InvestorExecutionContext = {
            claims: snapshot.claims,
            conversation,
            currentAssessment: input.currentAssessment ?? {
                confidence: null,
                currentPosition: null,
            },
            evidence: input.evidence,
            investorDefinitionId: member.investorDefinitionId,
            investorKey: member.investorKey,
            investorRevision: member.investorRevision,
            panel: snapshot.panel,
            phase,
            pitch: snapshot.pitch,
            sessionId: snapshot.sessionId,
            sessionRevision: snapshot.sessionRevision,
        };

        try {
            const proposal = await executor.run(
                context,
                { userId },
                {
                    configurable: {
                        thread_id: `${snapshot.sessionId}:${snapshot.executionId}`,
                        checkpoint_ns: `investor:${member.investorDefinitionId}:${phase}`,
                    },
                },
            );
            assertProposalReferencesContext(proposal, context);
            return { ...identity, proposal, status: 'completed' };
        } catch (error: unknown) {
            if (!(error instanceof TuringError)) {
                throw error;
            }
            return {
                ...identity,
                failure: {
                    code: error.code,
                    retryable: error.kind === 'temporarily_unavailable',
                },
                status: 'failed',
            };
        }
    }
}
