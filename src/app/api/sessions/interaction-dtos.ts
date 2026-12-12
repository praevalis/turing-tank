import type { SessionInteractionCommandResult } from '@/server/orchestration/application/session-interaction-orchestrator';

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
                      pendingTurns: state.pendingTurns,
                      phase: state.phase,
                      resolution: state.resolution,
                  },
    };
}
