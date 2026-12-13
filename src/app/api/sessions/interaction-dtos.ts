import type {
    SessionInteractionCommandResult,
    SessionInteractionProgress,
} from '@/server/orchestration/application/session-interaction-orchestrator';

/** Converts a live-interaction command result into a founder-safe response. */
export function toInteractionResponse(result: SessionInteractionCommandResult) {
    const state = result.graphState;
    return {
        execution: {
            completedAt: result.execution.completedAt?.toISOString() ?? null,
            errorCode: result.execution.errorCode,
            id: result.execution.id,
            status: result.execution.status,
        },
        session: {
            activeDurationMs: result.session.activeDurationMs.toString(),
            id: result.session.id,
            revision: result.session.revision.toString(),
            status: result.session.status,
        },
        interaction:
            state === null
                ? null
                : {
                      activeTurn: state.activeTurn,
                      conversation: state.conversation,
                      decisions: Object.values(state.outcomes).flatMap((outcome) => {
                          const proposal =
                              outcome.status === 'completed'
                                  ? outcome.proposal
                                  : outcome.lastSuccessfulProposal;
                          return proposal === undefined
                              ? []
                              : [
                                    {
                                        investorDefinitionId: outcome.investorDefinitionId,
                                        outcome: proposal.assessment.currentPosition,
                                        rationale: proposal.assessment.rationale,
                                    },
                                ];
                      }),
                      pendingTurns: state.pendingTurns,
                      phase: state.phase,
                      resolution: state.resolution,
                  },
    };
}

/** Converts an authenticated interaction progress projection into a founder-safe response. */
export function toInteractionProgressResponse(progress: SessionInteractionProgress) {
    return {
        execution: progress.execution,
        interaction: progress.interaction,
        progressStatus: progress.progressStatus,
        session: progress.session,
    };
}
