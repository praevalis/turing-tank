import { Overwrite, type LangGraphRunnableConfig } from '@langchain/langgraph';

import type {
    InvestorEvidenceContext,
    InvestorPanelMemberContext,
    InvestorProposal,
} from '@/server/investors/execution';

import { SessionGraphInputError } from '../errors';
import type { SessionInvestorExecution } from '../execution/investor-execution';
import type { SessionOrchestrationSnapshot } from '../execution/types';
import type { PanelPreparation } from '../panel/preparation';
import type { PanelTurnBuilder } from '../panel/turn-builder';
import type { PanelTurn } from '../panel/types';

import type { SessionOrchestrationGraphState, SessionOrchestrationGraphUpdate } from './state';

export interface InvestigationTask {
    snapshot: SessionOrchestrationSnapshot;
    member: InvestorPanelMemberContext;
    evidence: ReadonlyArray<InvestorEvidenceContext>;
}

/** Applies session workflow transitions to checkpoint state. */
export class SessionGraphTransitions {
    public constructor(
        private readonly investorExecution: SessionInvestorExecution,
        private readonly turnBuilder: PanelTurnBuilder,
        private readonly panelPreparation: Pick<PanelPreparation, 'prepare'>,
    ) {}

    /**
     * Applies a supplied snapshot after checking the checkpoint's pinned identity.
     * @param state Checkpoint and incoming command payload.
     * @returns The new snapshot update, or an empty update when unchanged.
     * @throws SessionGraphInputError If the command lacks a snapshot or changes a pinned identity.
     */
    public receiveCommand(state: SessionOrchestrationGraphState): SessionOrchestrationGraphUpdate {
        const requested = state.requestSnapshot;
        if (requested === null) {
            return {};
        }

        const pinned = state.command === 'start' ? state.snapshot : this.requireSnapshot(state);
        if (pinned !== null) {
            this.assertPinnedIdentity(pinned, requested);
        }

        return { snapshot: requested, requestSnapshot: null };
    }

    /**
     * Initializes checkpoint state from the pinned session snapshot.
     * @param state Checkpoint state at the start of an execution.
     * @param runtime Graph invocation configuration.
     * @returns Initial investigation state.
     * @throws SessionGraphInputError If the snapshot is missing.
     */
    public async initializeContext(
        state: SessionOrchestrationGraphState,
        runtime: LangGraphRunnableConfig,
    ): Promise<SessionOrchestrationGraphUpdate> {
        const snapshot = this.requireSnapshot(state);

        return {
            conversation: snapshot.conversation,
            activeTurn: null,
            ...(await this.panelPreparation.prepare(this.requireUserId(runtime), snapshot)),
            outcomes: new Overwrite({}),
            pendingResponse: null,
            pendingTurns: [],
            presentedDecisionInvestorIds: null,
            researchClaimIds: [],
            phase: 'investigation',
            questioningRound: 0,
            resolution: null,
        };
    }

    /**
     * Reloads accepted evidence before retrying investigation work.
     * @param state Restored investigation state.
     * @param runtime Graph invocation configuration.
     * @returns The shared evidence for this investigation.
     */
    public async refreshInvestigation(
        state: SessionOrchestrationGraphState,
        runtime: LangGraphRunnableConfig,
    ): Promise<SessionOrchestrationGraphUpdate> {
        const snapshot = this.requireSnapshot(state);
        const priorOutcomes = Object.values(state.outcomes);

        // A retry at the same revision uses the same evidence as its completed branches.
        if (
            priorOutcomes.length > 0 &&
            priorOutcomes.every(
                ({ inputSessionRevision }) => inputSessionRevision === snapshot.sessionRevision,
            )
        ) {
            return {};
        }

        return {
            conversation: snapshot.conversation,
            ...(await this.panelPreparation.prepare(this.requireUserId(runtime), snapshot)),
        };
    }

    /**
     * Executes the investigation for one selected panel member.
     * @param task Shared investigation inputs and the panel member assigned to this branch.
     * @param runtime Graph invocation configuration.
     * @returns The branch outcome keyed by the pinned investor definition ID.
     * @throws SessionGraphInputError If the authenticated user is missing.
     */
    public async investigate(
        { snapshot, member, evidence }: InvestigationTask,
        runtime: LangGraphRunnableConfig,
    ): Promise<SessionOrchestrationGraphUpdate> {
        const outcome = await this.investorExecution.run(
            {
                snapshot,
                member,
                conversation: snapshot.conversation,
                evidence,
                phase: 'investigation',
            },
            this.requireUserId(runtime),
        );

        return { outcomes: { [member.investorDefinitionId]: outcome } };
    }

    /**
     * Collects the investigation outcomes into the inputs for questioning.
     * @param state Checkpoint holding the investigation outcomes.
     * @returns The next phase and pending research requests.
     * @throws SessionGraphInputError If the snapshot is missing.
     */
    public finalizeInvestigation(
        state: SessionOrchestrationGraphState,
    ): SessionOrchestrationGraphUpdate {
        const { panel, sessionRevision } = this.requireSnapshot(state);
        const researchClaimIds = new Set<string>();

        for (const member of panel) {
            const outcome = state.outcomes[member.investorDefinitionId];

            if (
                outcome?.status !== 'completed' ||
                outcome.phase !== 'investigation' ||
                outcome.inputSessionRevision !== sessionRevision
            ) {
                return { phase: 'failed' };
            }

            for (const { claimId } of outcome.proposal.researchRequests) {
                researchClaimIds.add(claimId);
            }
        }

        return {
            researchClaimIds: [...researchClaimIds],
            phase: 'questioning',
            resolution: null,
        };
    }

    /**
     * Starts the first questioning round after a successful investigation.
     * @param state Checkpoint holding the initial panel assessments.
     * @param runtime Graph invocation configuration.
     * @returns The first turn or the applicable phase transition.
     * @throws SessionGraphInputError If the snapshot is missing.
     */
    public async prepareQuestioning(
        state: SessionOrchestrationGraphState,
        runtime: LangGraphRunnableConfig,
    ): Promise<SessionOrchestrationGraphUpdate> {
        if (state.phase === 'failed') {
            return {};
        }

        const { panel } = this.requireSnapshot(state);
        const next = this.completeIfAllPass(state, panel) ?? this.startRound(state, panel, 0);
        return this.prepareTransition(state, runtime, next);
    }

    /**
     * Applies the founder's response and resumes the investor responsible for the active turn.
     * @param state Checkpoint holding the active turn and the new or retained response.
     * @param runtime Graph invocation configuration.
     * @returns Updated conversation and outcome for the responding investor.
     * @throws SessionGraphInputError If the response cannot be routed to an investor.
     */
    public async applyFounderResponse(
        state: SessionOrchestrationGraphState,
        runtime: LangGraphRunnableConfig,
    ): Promise<SessionOrchestrationGraphUpdate> {
        const snapshot = this.requireSnapshot(state);
        const response = state.command === 'retry' ? state.pendingResponse : state.requestResponse;
        const activeTurn = state.activeTurn;
        if (
            response === null ||
            activeTurn === null ||
            response.investorDefinitionId !== activeTurn.investorDefinitionId
        ) {
            throw new SessionGraphInputError();
        }
        const { investorDefinitionId: id } = response;
        const text = typeof response.text === 'string' ? response.text.trim() : '';
        if (!text) {
            throw new SessionGraphInputError();
        }

        const member = snapshot.panel.find(
            ({ investorDefinitionId }) => investorDefinitionId === id,
        );
        const previousProposal = this.lastSuccessfulProposal(state.outcomes[id]);
        if (member === undefined || previousProposal === undefined) {
            throw new SessionGraphInputError();
        }

        const conversation = [...state.conversation, { actor: 'founder' as const, text }];
        const outcome = await this.investorExecution.run(
            {
                snapshot,
                member,
                conversation,
                evidence: state.evidence,
                currentAssessment: previousProposal.assessment,
                phase: 'questioning',
            },
            this.requireUserId(runtime),
        );
        if (outcome.status === 'failed') {
            return {
                outcomes: { [id]: { ...outcome, lastSuccessfulProposal: previousProposal } },
                pendingResponse: { investorDefinitionId: id, text },
                phase: 'failed',
                requestResponse: null,
            };
        }
        return {
            conversation,
            outcomes: { [id]: outcome },
            pendingResponse: null,
            phase: 'questioning',
            researchClaimIds: [
                ...state.researchClaimIds,
                ...outcome.proposal.researchRequests.map(({ claimId }) => claimId),
            ],
            requestResponse: null,
        };
    }

    /**
     * Presents the next turn or builds a fresh round from updated assessments.
     * @param state Checkpoint after the current investor processes the response.
     * @param runtime Graph invocation configuration.
     * @returns The next turn or the applicable phase transition.
     * @throws SessionGraphInputError If the snapshot or active turn is missing.
     */
    public async advanceQuestioning(
        state: SessionOrchestrationGraphState,
        runtime: LangGraphRunnableConfig,
    ): Promise<SessionOrchestrationGraphUpdate> {
        if (state.phase === 'failed') {
            return {};
        }
        if (state.activeTurn === null) {
            throw new SessionGraphInputError();
        }

        const { panel } = this.requireSnapshot(state);
        const completed = this.completeIfAllPass(state, panel);
        if (completed === null && state.pendingTurns.length > 0) {
            return this.presentNextTurn(panel, state.conversation, state.pendingTurns);
        }

        const next = completed ?? this.startRound(state, panel, state.questioningRound + 1);
        return this.prepareTransition(state, runtime, next);
    }

    /**
     * Enters timeout resolution and identifies decisions still due.
     * @param state Checkpoint when the active time budget expires.
     * @returns The timeout resolution update.
     */
    public resolveTimeout(state: SessionOrchestrationGraphState): SessionOrchestrationGraphUpdate {
        const { panel } = this.requireSnapshot(state);
        const presented = state.presentedDecisionInvestorIds;
        if (
            presented === null ||
            (state.phase !== 'questioning' &&
                state.phase !== 'resolution' &&
                !(state.phase === 'failed' && state.pendingResponse !== null)) ||
            !presented.every((id) =>
                panel.some(({ investorDefinitionId }) => investorDefinitionId === id),
            )
        ) {
            throw new SessionGraphInputError();
        }
        const pendingFinalDecisionInvestorIds = panel
            .map(({ investorDefinitionId }) => investorDefinitionId)
            .filter((id) => !presented.includes(id))
            .sort();

        return {
            activeTurn: null,
            pendingResponse: null,
            pendingTurns: [],
            presentedDecisionInvestorIds: null,
            phase: 'resolution',
            resolution: {
                pendingFinalDecisionInvestorIds,
                reason: 'time_expired',
            },
        };
    }

    private completeIfAllPass(
        state: SessionOrchestrationGraphState,
        panel: ReadonlyArray<InvestorPanelMemberContext>,
    ): SessionOrchestrationGraphUpdate | null {
        const allPass =
            panel.length > 0 &&
            panel.every(
                ({ investorDefinitionId }) =>
                    this.lastSuccessfulProposal(state.outcomes[investorDefinitionId])?.assessment
                        .currentPosition === 'pass',
            );
        return allPass
            ? {
                  activeTurn: null,
                  pendingTurns: [],
                  phase: 'completed',
                  resolution: { reason: 'all_pass' },
              }
            : null;
    }

    private startRound(
        state: SessionOrchestrationGraphState,
        panel: ReadonlyArray<InvestorPanelMemberContext>,
        round: number,
    ): SessionOrchestrationGraphUpdate {
        const turns = this.turnBuilder.buildTurns(
            panel,
            (id) => this.lastSuccessfulProposal(state.outcomes[id]),
            round,
        );
        return {
            ...this.presentNextTurn(panel, state.conversation, turns),
            phase: turns.length === 0 ? 'resolution' : 'questioning',
            questioningRound: round,
        };
    }

    /** Resolves the assessment that survives a failed questioning attempt. */
    private lastSuccessfulProposal(
        outcome: SessionOrchestrationGraphState['outcomes'][string] | undefined,
    ): InvestorProposal | undefined {
        return outcome?.status === 'completed' ? outcome.proposal : outcome?.lastSuccessfulProposal;
    }

    private presentNextTurn(
        panel: ReadonlyArray<InvestorPanelMemberContext>,
        conversation: SessionOrchestrationGraphState['conversation'],
        turns: ReadonlyArray<PanelTurn>,
    ): SessionOrchestrationGraphUpdate {
        const [activeTurn, ...pendingTurns] = turns;
        if (activeTurn === undefined) {
            return { activeTurn: null, pendingTurns };
        }
        const investor = panel.find(
            ({ investorDefinitionId }) => investorDefinitionId === activeTurn.investorDefinitionId,
        );
        if (investor === undefined) {
            throw new SessionGraphInputError();
        }

        return {
            activeTurn,
            conversation: [
                ...conversation,
                {
                    actor: 'investor',
                    investorDefinitionId: investor.investorDefinitionId,
                    investorKey: investor.investorKey,
                    text: this.turnText(activeTurn.interaction),
                },
            ],
            pendingTurns,
        };
    }

    private turnText(interaction: PanelTurn['interaction']): string {
        switch (interaction.type) {
            case 'anchor_challenge':
                return interaction.challenge;
            case 'ask_founder':
                return interaction.question;
            case 'request_founder_action':
                return interaction.instruction;
        }
    }

    /** Publishes the next state together with the inputs prepared for it. */
    private async prepareTransition(
        state: SessionOrchestrationGraphState,
        runtime: LangGraphRunnableConfig,
        update: SessionOrchestrationGraphUpdate,
    ): Promise<SessionOrchestrationGraphUpdate> {
        const prepared = await this.panelPreparation.prepare(
            this.requireUserId(runtime),
            this.requireSnapshot(state),
            state.researchClaimIds,
        );
        return {
            ...update,
            ...prepared,
            researchClaimIds: [],
        };
    }

    private requireSnapshot(state: SessionOrchestrationGraphState): SessionOrchestrationSnapshot {
        if (state.snapshot === null) {
            throw new SessionGraphInputError();
        }

        return state.snapshot;
    }

    /** A refreshed snapshot can advance the session revision while retaining its pinned panel. */
    private assertPinnedIdentity(
        pinned: SessionOrchestrationSnapshot,
        requested: SessionOrchestrationSnapshot,
    ): void {
        if (
            pinned.sessionId !== requested.sessionId ||
            (pinned.checkpointThreadId !== undefined &&
                pinned.checkpointThreadId !== requested.checkpointThreadId) ||
            (pinned.checkpointThreadId === undefined &&
                pinned.executionId !== requested.executionId) ||
            pinned.panel.length !== requested.panel.length
        ) {
            throw new SessionGraphInputError();
        }

        for (const [index, member] of pinned.panel.entries()) {
            const incoming = requested.panel[index];
            if (
                incoming === undefined ||
                incoming.investorDefinitionId !== member.investorDefinitionId ||
                incoming.investorKey !== member.investorKey ||
                incoming.investorRevision !== member.investorRevision
            ) {
                throw new SessionGraphInputError();
            }
        }
    }

    private requireUserId(runtime: LangGraphRunnableConfig): string {
        const context: unknown = runtime.context;
        if (typeof context !== 'object' || context === null || !('userId' in context)) {
            throw new SessionGraphInputError();
        }

        const { userId } = context;
        if (typeof userId !== 'string' || userId.trim() === '') {
            throw new SessionGraphInputError();
        }

        return userId;
    }
}
