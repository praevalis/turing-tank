import {
    END,
    Send,
    START,
    StateGraph,
    type BaseCheckpointSaver,
    type LangGraphRunnableConfig,
} from '@langchain/langgraph';

import { graphRuntimeContext, type GraphRuntimeContext } from '@/server/platform/graph-context';

import { SessionGraphInputError } from '../errors';
import {
    SessionInvestorExecution,
    type SessionInvestorExecutor,
} from '../execution/investor-execution';
import type { PanelPreparation } from '../panel/preparation';
import { PanelTurnBuilder } from '../panel/turn-builder';

import {
    sessionOrchestrationState,
    type SessionGraphInput,
    type SessionOrchestrationGraphState,
} from './state';
import { SessionGraphTransitions, type InvestigationTask } from './transitions';

export interface SessionOrchestrationGraphDependencies {
    checkpointer?: BaseCheckpointSaver | false;
    investors: ReadonlyMap<string, SessionInvestorExecutor>;
    turnBuilder?: PanelTurnBuilder;
    panelPreparation: Pick<PanelPreparation, 'prepare'>;
}

/** Coordinates parallel investor work and recoverable questioning state. */
export class SessionOrchestrationGraphRunner {
    private readonly graph: ReturnType<SessionOrchestrationGraphRunner['composeGraph']>;

    public constructor(dependencies: SessionOrchestrationGraphDependencies) {
        const transitions = new SessionGraphTransitions(
            new SessionInvestorExecution(dependencies.investors),
            dependencies.turnBuilder ?? new PanelTurnBuilder(),
            dependencies.panelPreparation,
        );
        this.graph = this.composeGraph(transitions, dependencies.checkpointer);
    }

    /**
     * Executes or resumes one checkpointed session orchestration run.
     * @param input Workflow command and its payload.
     * @param runtimeContext Authenticated execution context.
     * @param config Optional LangGraph invocation settings, including the checkpoint thread.
     * @returns The checkpoint state after the command.
     * @throws SessionGraphInputError If the command lacks its required inputs.
     */
    public async run(
        input: SessionGraphInput,
        runtimeContext: GraphRuntimeContext,
        config?: Omit<LangGraphRunnableConfig, 'context'>,
    ): Promise<SessionOrchestrationGraphState> {
        const command = input.command ?? 'start';
        if (command === 'start' && input.context === undefined) {
            throw new SessionGraphInputError();
        }
        const stateInput = {
            requestSnapshot: input.context ?? null,
            command,
            requestResponse:
                input.command === 'founder_response'
                    ? {
                          investorDefinitionId: input.respondingInvestorDefinitionId,
                          text: input.founderResponse,
                      }
                    : null,
            ...(input.command === 'timeout' && {
                presentedDecisionInvestorIds: input.presentedDecisionInvestorIds ?? null,
            }),
        };

        const threadId =
            config?.configurable?.thread_id ??
            (input.context === undefined
                ? undefined
                : (input.context.checkpointThreadId ??
                  `${input.context.sessionId}:${input.context.executionId}`));
        return this.graph.invoke(stateInput, {
            ...config,
            ...(threadId !== undefined && {
                configurable: { ...config?.configurable, thread_id: threadId },
            }),
            context: runtimeContext,
        });
    }

    /**
     * Resumes pending checkpoint work without routing a new command through the graph entry.
     * @param threadId Stable checkpoint thread to resume.
     * @param runtimeContext Authenticated execution context.
     * @returns The checkpoint state after the pending work completes.
     */
    public async resume(
        threadId: string,
        runtimeContext: GraphRuntimeContext,
    ): Promise<SessionOrchestrationGraphState> {
        return this.graph.invoke(null, {
            configurable: { thread_id: threadId },
            context: runtimeContext,
        });
    }

    /**
     * Reads the latest checkpoint without executing graph work.
     * @param threadId Stable checkpoint thread to inspect.
     * @returns The latest graph state snapshot.
     */
    public getCheckpointState(threadId: string) {
        return this.graph.getState({ configurable: { thread_id: threadId } });
    }

    /** @returns The compiled graph for application composition and checkpoint inspection. */
    public getGraph() {
        return this.graph;
    }

    private composeGraph(
        transitions: SessionGraphTransitions,
        checkpointer?: BaseCheckpointSaver | false,
    ) {
        const graph = new StateGraph(sessionOrchestrationState, graphRuntimeContext)
            .addNode('entry', (state) => transitions.receiveCommand(state))
            .addNode('initialize_context', (state, runtime) =>
                transitions.initializeContext(state, runtime),
            )
            .addNode('retry_investigation', (state, runtime) =>
                transitions.refreshInvestigation(state, runtime),
            )
            .addNode('finalize_investigation', (state) => transitions.finalizeInvestigation(state))
            .addNode('prepare_questioning', (state, runtime) =>
                transitions.prepareQuestioning(state, runtime),
            )
            .addNode('resume_question', (state, runtime) =>
                transitions.applyFounderResponse(state, runtime),
            )
            .addNode('advance_questioning', (state, runtime) =>
                transitions.advanceQuestioning(state, runtime),
            )
            .addNode('resolve_timeout', (state) => transitions.resolveTimeout(state))
            .addNode('investigate_investor', (task: InvestigationTask, runtime) =>
                transitions.investigate(task, runtime),
            );

        graph
            .addEdge(START, 'entry')
            .addConditionalEdges('entry', (state) => this.routeEntry(state), [
                'initialize_context',
                'retry_investigation',
                'resume_question',
                'resolve_timeout',
            ])
            .addConditionalEdges(
                'initialize_context',
                (state) => this.dispatchInvestigation(state),
                ['investigate_investor', 'finalize_investigation'],
            )
            .addConditionalEdges(
                'retry_investigation',
                (state) => this.dispatchInvestigation(state),
                ['investigate_investor', 'finalize_investigation'],
            )
            .addEdge('investigate_investor', 'finalize_investigation')
            .addEdge('finalize_investigation', 'prepare_questioning')
            .addEdge('prepare_questioning', END)
            .addEdge('resume_question', 'advance_questioning')
            .addEdge('advance_questioning', END)
            .addEdge('resolve_timeout', END);

        return graph.compile(checkpointer === undefined ? {} : { checkpointer });
    }

    /** Dispatches one branch per pinned investor who still needs to investigate this revision. */
    private dispatchInvestigation(
        state: SessionOrchestrationGraphState,
    ): Array<Send<'investigate_investor', InvestigationTask>> | 'finalize_investigation' {
        if (state.snapshot === null) {
            throw new SessionGraphInputError();
        }

        const snapshot = { ...state.snapshot, conversation: state.conversation };
        const definitionIds = new Set(
            snapshot.panel.map(({ investorDefinitionId }) => investorDefinitionId),
        );
        // Outcomes merge by definition ID, so every branch needs a distinct key.
        if (definitionIds.size === 0 || definitionIds.size !== snapshot.panel.length) {
            throw new SessionGraphInputError();
        }

        const tasks = [];
        for (const member of snapshot.panel) {
            const id = member.investorDefinitionId;
            const previous = state.outcomes[id];
            if (
                state.command === 'retry' &&
                previous?.status === 'completed' &&
                previous.phase === 'investigation' &&
                previous.investorDefinitionId === id &&
                previous.inputSessionRevision === snapshot.sessionRevision
            ) {
                continue;
            }
            tasks.push(
                new Send('investigate_investor', {
                    snapshot,
                    member,
                    evidence: state.evidence,
                } satisfies InvestigationTask),
            );
        }
        return tasks.length === 0 ? 'finalize_investigation' : tasks;
    }

    private routeEntry(
        state: SessionOrchestrationGraphState,
    ): 'initialize_context' | 'retry_investigation' | 'resume_question' | 'resolve_timeout' {
        switch (state.command) {
            case 'start':
                return 'initialize_context';
            case 'timeout':
                return 'resolve_timeout';
            case 'founder_response':
                if (state.phase !== 'questioning') {
                    throw new SessionGraphInputError();
                }
                return 'resume_question';
            case 'retry':
                if (state.phase !== 'failed') {
                    throw new SessionGraphInputError();
                }
                return state.pendingResponse === null ? 'retry_investigation' : 'resume_question';
        }
    }
}
