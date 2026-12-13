import { createHash, randomUUID } from 'node:crypto';

import type { InvestorPosition } from '@/server/investors/domain/enums';
import type {
    InvestorClaimContext,
    InvestorConversationTurn,
    InvestorExecutionContext,
    InvestorPanelMemberContext,
    InvestorPitchContext,
} from '@/server/investors/execution';
import type { GraphRuntimeContext } from '@/server/platform/graph-context';
import type {
    Decision,
    PositionChange,
    Session,
    SessionEvent,
    SessionExecution,
} from '@/server/sessions/domain/entities';
import type { SessionExecutionRequestKind } from '@/server/sessions/domain/enums';
import {
    SessionExecutionActiveError,
    SessionExecutionNotFoundError,
    SessionNotFoundError,
    SessionStateConflictError,
} from '@/server/sessions/domain/errors';

import { SessionGraphResultStaleError } from '../errors';
import type { SessionOrchestrationSnapshot } from '../execution/types';
import {
    assertConversationPrefix,
    assertCurrentInvestorTurn,
    assertGraphResultRevision,
    validateInvestorExecutionOutcome,
} from '../execution/validation';
import { SessionOrchestrationGraphRunner } from '../graph/runner';
import type { SessionGraphInput, SessionOrchestrationGraphState } from '../graph/state';

import type {
    SessionInteractionRepositories,
    SessionInteractionUnitOfWork,
} from './session-interaction-ports';

export interface SessionInteractionCommandResult {
    execution: SessionExecution;
    graphState: SessionOrchestrationGraphState | null;
    session: Session;
}

export interface SessionInteractionProgress {
    execution: Pick<
        SessionExecution,
        'completionReason' | 'errorCode' | 'id' | 'revision' | 'status'
    >;
    interaction:
        | (Pick<
              SessionOrchestrationGraphState,
              'activeTurn' | 'conversation' | 'pendingTurns' | 'phase' | 'resolution'
          > & {
              decisions: ReadonlyArray<{
                  investorDefinitionId: string;
                  outcome: InvestorPosition;
                  rationale: string;
              }>;
          })
        | null;
    progressStatus:
        | 'awaiting_input'
        | 'completed'
        | 'failed'
        | 'investigating'
        | 'paused'
        | 'preparing'
        | 'questioning'
        | 'resolution'
        | 'stale'
        | 'time_expired';
    session: {
        activeBudgetMs: string;
        activeDurationMs: string;
        activeTimerStartedAt: string | null;
        id: string;
        revision: string;
        status: Session['status'];
    };
}

export interface SessionInteractionGraph {
    getCheckpointState(
        threadId: string,
    ): ReturnType<SessionOrchestrationGraphRunner['getCheckpointState']>;
    resume(
        threadId: string,
        runtimeContext: GraphRuntimeContext,
    ): Promise<SessionOrchestrationGraphState>;
    run(
        input: SessionGraphInput,
        runtimeContext: GraphRuntimeContext,
        config?: { configurable?: { thread_id?: string } },
    ): Promise<SessionOrchestrationGraphState>;
}

interface PreparedCommand {
    claimToken: string;
    execution: SessionExecution;
    session: Session;
    snapshot: SessionOrchestrationSnapshot;
    timerExpired: boolean;
    threadId: string;
}

/** Coordinates live-interaction commands around checkpointed graph work and short commits. */
export class SessionInteractionOrchestrator {
    public constructor(
        private readonly unitOfWork: SessionInteractionUnitOfWork,
        private readonly graph: SessionInteractionGraph,
        private readonly executionLeaseSeconds = 120,
    ) {}

    /** Starts investigation and the first questioning turn for an active session. */
    public async start(
        userId: string,
        sessionId: string,
        idempotencyKey: string,
    ): Promise<SessionInteractionCommandResult> {
        const prepared = await this.prepare(
            userId,
            sessionId,
            'start_interaction',
            idempotencyKey,
            { sessionId },
        );
        if (prepared === null) {
            return this.reusedResult(userId, sessionId, idempotencyKey);
        }

        return this.executePrepared(userId, prepared, {
            command: 'start',
            context: prepared.snapshot,
        });
    }

    /** Submits a founder response for the currently presented investor turn. */
    public async founderResponse(
        userId: string,
        sessionId: string,
        founderResponse: string,
        respondingInvestorDefinitionId: string,
        idempotencyKey: string,
    ): Promise<SessionInteractionCommandResult> {
        const prepared = await this.prepare(userId, sessionId, 'founder_response', idempotencyKey, {
            founderResponse,
            respondingInvestorDefinitionId,
            sessionId,
        });
        if (prepared === null) {
            return this.reusedResult(userId, sessionId, idempotencyKey);
        }

        if (prepared.timerExpired) {
            return this.executeTimeoutPrepared(userId, prepared);
        }

        const checkpoint = await this.graph.getCheckpointState(prepared.threadId);
        try {
            assertCurrentInvestorTurn(checkpoint.values, respondingInvestorDefinitionId);
        } catch (error: unknown) {
            await this.markFailed(
                userId,
                prepared.execution,
                'session_turn_conflict',
                prepared.claimToken,
            );
            throw error;
        }

        return this.executePrepared(userId, prepared, {
            command: 'founder_response',
            context: prepared.snapshot,
            founderResponse,
            respondingInvestorDefinitionId,
        });
    }

    /** Retries a graph command that reached its explicit failed phase. */
    public async retry(
        userId: string,
        sessionId: string,
        idempotencyKey: string,
    ): Promise<SessionInteractionCommandResult> {
        const prepared = await this.prepare(userId, sessionId, 'retry', idempotencyKey, {
            sessionId,
        });
        if (prepared === null) {
            return this.reusedResult(userId, sessionId, idempotencyKey);
        }

        if (prepared.timerExpired) {
            return this.executeTimeoutPrepared(userId, prepared);
        }

        const checkpoint = await this.graph.getCheckpointState(prepared.threadId);
        if (checkpoint.values.phase !== 'failed') {
            await this.markFailed(
                userId,
                prepared.execution,
                'session_retry_invalid',
                prepared.claimToken,
            );
            throw new SessionStateConflictError();
        }

        return this.executePrepared(userId, prepared, { command: 'retry' });
    }

    /** Resumes a pending checkpoint without routing a new retry command through the graph. */
    public async resume(
        userId: string,
        sessionId: string,
        executionId: string,
    ): Promise<SessionInteractionCommandResult> {
        const prepared = await this.prepareExistingExecution(userId, sessionId, executionId);
        if (prepared.timerExpired) {
            return this.executeTimeoutPrepared(userId, prepared);
        }
        const checkpoint = await this.graph.getCheckpointState(prepared.threadId);

        if (checkpoint.next.length === 0) {
            if (checkpoint.values.phase === 'failed') {
                throw new SessionStateConflictError();
            }

            return this.commit(userId, prepared, checkpoint.values);
        }

        let state: SessionOrchestrationGraphState;
        const heartbeat = setInterval(
            () => {
                void this.unitOfWork
                    .run(userId, ({ executions }) =>
                        executions.renewClaim({
                            claimToken: prepared.claimToken,
                            executionId: prepared.execution.id,
                            leaseSeconds: this.executionLeaseSeconds,
                        }),
                    )
                    .catch(() => undefined);
            },
            Math.max(1_000, Math.floor((this.executionLeaseSeconds * 1_000) / 3)),
        );
        try {
            state = await this.graph.resume(prepared.threadId, { userId });
        } catch (error: unknown) {
            await this.markPaused(userId, prepared.execution, prepared.claimToken);
            throw error;
        } finally {
            clearInterval(heartbeat);
        }

        try {
            return await this.commit(userId, prepared, state);
        } catch (error: unknown) {
            if (error instanceof SessionGraphResultStaleError) {
                await this.markStale(userId, prepared.execution, prepared.claimToken);
            }
            throw error;
        }
    }

    /** Resolves an expired founder-facing interaction without requiring another founder command. */
    public async expireIfDue(
        userId: string,
        sessionId: string,
    ): Promise<SessionInteractionCommandResult | null> {
        const prepared = await this.prepareExpiredExecution(userId, sessionId);
        return prepared === null ? null : this.executeTimeoutPrepared(userId, prepared);
    }

    /** Reads founder-safe progress and reconciles an expired founder-facing timer first. */
    public async getProgress(
        userId: string,
        sessionId: string,
        executionId: string,
    ): Promise<SessionInteractionProgress> {
        const expired = await this.expireIfDue(userId, sessionId);
        if (expired !== null && expired.execution.id === executionId) {
            const checkpoint = await this.graph.getCheckpointState(
                `session:${sessionId}:live-interaction`,
            );
            return this.toProgress(
                expired.session,
                expired.execution,
                checkpoint.values,
                expired.session.activeDurationMs,
            );
        }

        const result = await this.unitOfWork.run(userId, async ({ executions, sessions }) => {
            const session = await sessions.findById(sessionId);
            const execution = await executions.findById(executionId);
            if (
                session === undefined ||
                execution === undefined ||
                execution.sessionId !== sessionId
            ) {
                throw new SessionExecutionNotFoundError();
            }
            const activeDurationMs = await sessions.readActiveDuration(sessionId);
            if (activeDurationMs === undefined) {
                throw new SessionNotFoundError();
            }
            return { activeDurationMs, execution, session };
        });

        const checkpoint = await this.graph.getCheckpointState(
            `session:${sessionId}:live-interaction`,
        );
        return this.toProgress(
            result.session,
            result.execution,
            checkpoint.values,
            result.activeDurationMs,
        );
    }

    private toProgress(
        session: Session,
        execution: SessionExecution,
        state: SessionOrchestrationGraphState | null,
        activeDurationMs: bigint,
    ): SessionInteractionProgress {
        const progressStatus =
            state === null
                ? this.progressStatusForExecution(execution)
                : this.progressStatusForState(execution, state);

        return {
            execution: {
                completionReason: execution.completionReason,
                errorCode: execution.errorCode,
                id: execution.id,
                revision: execution.revision,
                status: execution.status,
            },
            interaction:
                state === null
                    ? null
                    : {
                          activeTurn: state.activeTurn,
                          conversation: state.conversation,
                          decisions: this.decisionSummaries(state),
                          pendingTurns: state.pendingTurns,
                          phase: state.phase,
                          resolution: state.resolution,
                      },
            progressStatus,
            session: {
                activeBudgetMs: session.activeBudgetMs.toString(),
                activeDurationMs: activeDurationMs.toString(),
                activeTimerStartedAt: session.activeTimerStartedAt?.toISOString() ?? null,
                id: session.id,
                revision: session.revision.toString(),
                status: session.status,
            },
        };
    }

    private decisionSummaries(state: SessionOrchestrationGraphState): ReadonlyArray<{
        investorDefinitionId: string;
        outcome: InvestorPosition;
        rationale: string;
    }> {
        return Object.values(state.outcomes).flatMap((outcome) => {
            const proposal =
                outcome.status === 'completed' ? outcome.proposal : outcome.lastSuccessfulProposal;
            return proposal === undefined
                ? []
                : [
                      {
                          investorDefinitionId: outcome.investorDefinitionId,
                          outcome: proposal.assessment.currentPosition,
                          rationale: proposal.assessment.rationale,
                      },
                  ];
        });
    }

    private progressStatusForExecution(
        execution: SessionExecution,
    ): SessionInteractionProgress['progressStatus'] {
        if (execution.status === 'stale') {
            return 'stale';
        }
        if (execution.status === 'completed') {
            return execution.completionReason === 'time_expired' ? 'time_expired' : 'completed';
        }
        if (execution.status === 'failed') {
            return 'failed';
        }
        if (execution.status === 'paused') {
            return 'paused';
        }
        if (execution.status === 'awaiting_input') {
            return 'awaiting_input';
        }
        return 'preparing';
    }

    private progressStatusForState(
        execution: SessionExecution,
        state: SessionOrchestrationGraphState,
    ): SessionInteractionProgress['progressStatus'] {
        const executionStatus = this.progressStatusForExecution(execution);
        if (
            executionStatus === 'stale' ||
            executionStatus === 'completed' ||
            executionStatus === 'failed' ||
            executionStatus === 'paused' ||
            executionStatus === 'time_expired'
        ) {
            return executionStatus;
        }
        if (state.phase === 'investigation') {
            return 'investigating';
        }
        if (state.phase === 'questioning') {
            return state.activeTurn === null ? 'questioning' : 'awaiting_input';
        }
        if (state.phase === 'resolution') {
            return 'resolution';
        }
        if (state.phase === 'completed') {
            return 'completed';
        }
        if (state.phase === 'failed') {
            return 'failed';
        }
        return 'preparing';
    }

    private async executePrepared(
        userId: string,
        prepared: PreparedCommand,
        input: SessionGraphInput,
    ): Promise<SessionInteractionCommandResult> {
        if (prepared.timerExpired) {
            return this.executeTimeoutPrepared(userId, prepared);
        }

        let state: SessionOrchestrationGraphState;
        const heartbeat = setInterval(
            () => {
                void this.unitOfWork
                    .run(userId, ({ executions }) =>
                        executions.renewClaim({
                            claimToken: prepared.claimToken,
                            executionId: prepared.execution.id,
                            leaseSeconds: this.executionLeaseSeconds,
                        }),
                    )
                    .catch(() => undefined);
            },
            Math.max(1_000, Math.floor((this.executionLeaseSeconds * 1_000) / 3)),
        );
        try {
            state = await this.graph.run(
                input,
                { userId },
                {
                    configurable: { thread_id: prepared.threadId },
                },
            );
        } catch (error: unknown) {
            await this.markPaused(userId, prepared.execution, prepared.claimToken);
            throw error;
        } finally {
            clearInterval(heartbeat);
        }

        try {
            return await this.commit(userId, prepared, state);
        } catch (error: unknown) {
            if (error instanceof SessionGraphResultStaleError) {
                await this.markStale(userId, prepared.execution, prepared.claimToken);
            }
            throw error;
        }
    }

    private async executeTimeoutPrepared(
        userId: string,
        prepared: PreparedCommand,
    ): Promise<SessionInteractionCommandResult> {
        const checkpoint = await this.graph.getCheckpointState(prepared.threadId);
        if (
            checkpoint.values.phase === 'completed' ||
            checkpoint.values.phase === 'resolution' ||
            (checkpoint.values.phase === 'failed' && checkpoint.values.pendingResponse === null)
        ) {
            return this.commit(userId, prepared, checkpoint.values);
        }

        let state: SessionOrchestrationGraphState;
        try {
            state = await this.graph.run(
                {
                    command: 'timeout',
                    context: prepared.snapshot,
                    presentedDecisionInvestorIds:
                        checkpoint.values.presentedDecisionInvestorIds ?? [],
                },
                { userId },
                { configurable: { thread_id: prepared.threadId } },
            );
        } catch (error: unknown) {
            await this.markPaused(userId, prepared.execution, prepared.claimToken);
            throw error;
        }

        try {
            return await this.commit(userId, prepared, state);
        } catch (error: unknown) {
            if (error instanceof SessionGraphResultStaleError) {
                await this.markStale(userId, prepared.execution, prepared.claimToken);
            }
            throw error;
        }
    }

    private async prepare(
        userId: string,
        sessionId: string,
        requestKind: SessionExecutionRequestKind,
        idempotencyKey: string,
        digestInput: Record<string, string>,
    ): Promise<PreparedCommand | null> {
        const requestDigest = digest(digestInput);
        const checkpointThreadId = `session:${sessionId}:live-interaction`;
        return this.unitOfWork.run(userId, async (repositories) => {
            let session = await this.findSession(repositories, sessionId, true);
            if (session.status !== 'active' || session.pitchId === null) {
                throw new SessionStateConflictError();
            }
            const executionResult = await repositories.executions.createOrReuse({
                idempotencyKey,
                requestDigest,
                requestKind,
                sessionId,
            });
            if (executionResult === undefined) {
                throw new SessionNotFoundError();
            }

            if (executionResult.reused) {
                return null;
            }

            if (requestKind === 'founder_response' || requestKind === 'retry') {
                const paused = await repositories.sessions.updateActiveTimer(
                    session.id,
                    session.revision,
                    'pause',
                );
                if (paused === undefined) {
                    throw new SessionGraphResultStaleError();
                }
                session = paused;
            }

            const activeExecutions = (
                await repositories.executions.listBySessionId(sessionId)
            ).filter(
                (execution) =>
                    execution.id !== executionResult.execution.id &&
                    (execution.status === 'queued' ||
                        execution.status === 'running' ||
                        execution.status === 'paused'),
            );
            if (activeExecutions.length > 0) {
                throw new SessionExecutionActiveError();
            }
            const claimToken = randomUUID();
            const running = await repositories.executions.claim({
                claimToken,
                executionId: executionResult.execution.id,
                expectedRevision: executionResult.execution.revision,
                leaseSeconds: this.executionLeaseSeconds,
                status: 'queued',
            });
            if (running === undefined) {
                throw new SessionExecutionActiveError();
            }

            return {
                claimToken,
                execution: running,
                session,
                snapshot: await this.buildSnapshot(
                    repositories,
                    session,
                    running.id,
                    checkpointThreadId,
                ),
                timerExpired: session.activeDurationMs >= session.activeBudgetMs,
                threadId: checkpointThreadId,
            };
        });
    }

    private async prepareExistingExecution(
        userId: string,
        sessionId: string,
        executionId: string,
    ): Promise<PreparedCommand> {
        const checkpointThreadId = `session:${sessionId}:live-interaction`;
        return this.unitOfWork.run(userId, async (repositories) => {
            const session = await this.findSession(repositories, sessionId, true);
            const execution = await repositories.executions.findByIdForUpdate(executionId);
            if (execution === undefined || execution.sessionId !== session.id) {
                throw new SessionExecutionNotFoundError();
            }
            if (execution.status !== 'running' && execution.status !== 'paused') {
                throw new SessionStateConflictError();
            }

            const paused = await repositories.sessions.updateActiveTimer(
                session.id,
                session.revision,
                'pause',
            );
            if (paused === undefined) {
                throw new SessionGraphResultStaleError();
            }

            const claimToken = randomUUID();
            const running = await repositories.executions.claim({
                claimToken,
                executionId: execution.id,
                expectedRevision: execution.revision,
                leaseSeconds: this.executionLeaseSeconds,
                status: execution.status,
            });
            if (running === undefined) {
                throw new SessionExecutionActiveError();
            }

            return {
                claimToken,
                execution: running,
                session: paused,
                snapshot: await this.buildSnapshot(
                    repositories,
                    paused,
                    running.id,
                    checkpointThreadId,
                ),
                timerExpired: paused.activeDurationMs >= paused.activeBudgetMs,
                threadId: checkpointThreadId,
            };
        });
    }

    private async prepareExpiredExecution(
        userId: string,
        sessionId: string,
    ): Promise<PreparedCommand | null> {
        const checkpointThreadId = `session:${sessionId}:live-interaction`;
        return this.unitOfWork.run(userId, async (repositories) => {
            let session = await this.findSession(repositories, sessionId, true);
            if (session.status !== 'active') {
                return null;
            }

            const activeDuration = await repositories.sessions.readActiveDuration(session.id);
            if (activeDuration === undefined) {
                throw new SessionNotFoundError();
            }
            if (activeDuration < session.activeBudgetMs) {
                return null;
            }

            const execution = (await repositories.executions.listBySessionId(session.id))
                .filter(
                    ({ claimExpiresAt, status }) =>
                        status === 'awaiting_input' ||
                        (status === 'running' &&
                            claimExpiresAt !== null &&
                            claimExpiresAt.getTime() <= Date.now()),
                )
                .at(-1);
            if (execution === undefined) {
                return null;
            }

            const paused = await repositories.sessions.updateActiveTimer(
                session.id,
                session.revision,
                'pause',
            );
            if (paused === undefined) {
                throw new SessionGraphResultStaleError();
            }
            session = paused;

            const claimToken = randomUUID();
            const claimStatus =
                execution.status === 'running' ? ('running' as const) : ('awaiting_input' as const);
            const running = await repositories.executions.claim({
                claimToken,
                executionId: execution.id,
                expectedRevision: execution.revision,
                leaseSeconds: this.executionLeaseSeconds,
                status: claimStatus,
            });
            if (running === undefined) {
                return null;
            }

            return {
                claimToken,
                execution: running,
                session,
                snapshot: await this.buildSnapshot(
                    repositories,
                    session,
                    running.id,
                    checkpointThreadId,
                ),
                timerExpired: true,
                threadId: checkpointThreadId,
            };
        });
    }

    private async commit(
        userId: string,
        prepared: PreparedCommand,
        state: SessionOrchestrationGraphState,
    ): Promise<SessionInteractionCommandResult> {
        return this.unitOfWork.run(userId, async (repositories) => {
            const session = await this.findSession(repositories, prepared.session.id, true);
            const execution = await repositories.executions.findByIdForUpdate(
                prepared.execution.id,
            );
            if (
                execution === undefined ||
                execution.status !== 'running' ||
                execution.claimToken !== prepared.claimToken ||
                session.revision !== BigInt(prepared.snapshot.sessionRevision)
            ) {
                throw new SessionGraphResultStaleError();
            }

            if (state.phase !== 'failed') {
                assertGraphResultRevision(
                    state.snapshot,
                    prepared.snapshot.sessionId,
                    BigInt(prepared.snapshot.sessionRevision),
                    session.revision,
                );
                await this.validateOutcomes(state, prepared.snapshot, session.revision);
            }

            const persistedEvents = await repositories.events.listBySessionId(session.id);
            assertConversationPrefix(prepared.snapshot.conversation, state.conversation);
            const newEvents =
                state.phase === 'failed'
                    ? []
                    : await this.persistConversationDelta(
                          repositories,
                          userId,
                          session.id,
                          prepared.snapshot.conversation.length,
                          state.conversation,
                      );
            const allEvents = [...persistedEvents, ...newEvents];
            const positionChanges = await this.persistPositionChanges(
                repositories,
                state,
                allEvents,
                persistedEvents,
                newEvents,
            );
            const decisions = await this.persistDecisions(
                repositories,
                state,
                session.id,
                allEvents,
                persistedEvents,
                newEvents,
            );
            const finalEvents = await repositories.events.listBySessionId(session.id);

            const changed = newEvents.length + positionChanges.length + decisions.length > 0;
            let committedSession = changed
                ? await repositories.sessions.advanceRevision(session.id, session.revision)
                : session;
            if (committedSession === undefined) {
                throw new SessionGraphResultStaleError();
            }

            if (state.phase === 'questioning' && state.activeTurn !== null) {
                const timedSession = await repositories.sessions.updateActiveTimer(
                    committedSession.id,
                    committedSession.revision,
                    'start',
                );
                if (timedSession === undefined) {
                    throw new SessionGraphResultStaleError();
                }
                committedSession = timedSession;
            }

            const executionStatus = this.executionStatus(state);
            const updatedExecution = await repositories.executions.updateStatus({
                claimToken: prepared.claimToken,
                completionReason:
                    state.resolution?.reason === 'time_expired'
                        ? 'time_expired'
                        : executionStatus === 'completed'
                          ? 'decisions_reached'
                          : null,
                completedAt: executionStatus === 'completed' ? new Date() : null,
                errorCode: this.failureCode(state),
                expectedRevision: execution.revision,
                executionId: execution.id,
                lastEventId: finalEvents.at(-1)?.id ?? execution.lastEventId,
                status: executionStatus,
            });
            if (updatedExecution === undefined) {
                throw new SessionGraphResultStaleError();
            }

            return {
                execution: updatedExecution,
                graphState: state,
                session: committedSession,
            };
        });
    }

    private async buildSnapshot(
        repositories: SessionInteractionRepositories,
        session: Session,
        executionId: string,
        checkpointThreadId: string,
    ): Promise<SessionOrchestrationSnapshot> {
        const pitchId = session.pitchId;
        if (pitchId === null) {
            throw new SessionStateConflictError();
        }
        const pitch = await repositories.pitches.findById(pitchId);
        if (pitch === undefined) {
            throw new SessionNotFoundError();
        }

        const claims = (await repositories.claims.listByPitchId(pitch.id))
            .filter(
                (claim) =>
                    claim.confirmationStatus === 'confirmed' && claim.supersededByClaimId === null,
            )
            .map(({ claimKind, claimText, id }): InvestorClaimContext => ({
                claimKind,
                claimText,
                id,
            }));
        const memberships = await repositories.sessionInvestorDefinitions.listBySessionId(
            session.id,
        );
        const definitions = await repositories.investorDefinitions.findByIds(
            memberships.map(({ investorDefinitionId }) => investorDefinitionId),
        );
        const definitionsById = new Map(
            definitions.map((definition) => [definition.id, definition]),
        );
        const panel: InvestorPanelMemberContext[] = memberships.map((membership) => {
            const definition = definitionsById.get(membership.investorDefinitionId);
            if (definition === undefined) {
                throw new SessionStateConflictError();
            }
            return {
                investorDefinitionId: definition.id,
                investorKey: definition.investorKey,
                investorRevision: definition.revision,
            };
        });

        const events = await repositories.events.listBySessionId(session.id);
        const panelIds = new Set(panel.map(({ investorDefinitionId }) => investorDefinitionId));
        const conversation: InvestorConversationTurn[] = events.flatMap(
            (event): ReadonlyArray<InvestorConversationTurn> => {
                if (event.content === null) {
                    return [];
                }
                if (event.actorType === 'founder' && event.actorId === session.userId) {
                    return [{ actor: 'founder', text: event.content }];
                }
                const member = panel.find(
                    ({ investorDefinitionId }) => investorDefinitionId === event.actorId,
                );
                return member === undefined || !panelIds.has(event.actorId)
                    ? []
                    : [
                          {
                              actor: 'investor' as const,
                              investorDefinitionId: member.investorDefinitionId,
                              investorKey: member.investorKey,
                              text: event.content,
                          },
                      ];
            },
        );

        const investorPitch: InvestorPitchContext = {
            fundraisingAmount: pitch.fundraisingAmount,
            fundraisingCurrency: pitch.fundraisingCurrency,
            fundraisingUse: pitch.fundraisingUse,
            textInput: pitch.textInput,
            valuationTerms: pitch.valuationTerms,
        };
        return {
            claims,
            conversation,
            executionId,
            panel,
            pitch: investorPitch,
            sessionId: session.id,
            sessionRevision: session.revision.toString(),
            checkpointThreadId,
        };
    }

    private async validateOutcomes(
        state: SessionOrchestrationGraphState,
        snapshot: SessionOrchestrationSnapshot,
        currentRevision: bigint,
    ): Promise<void> {
        const panelById = new Map(
            snapshot.panel.map((member) => [member.investorDefinitionId, member]),
        );
        const evidence = state.evidence;
        for (const outcome of Object.values(state.outcomes)) {
            const member = panelById.get(outcome.investorDefinitionId);
            if (member === undefined) {
                throw new SessionGraphResultStaleError();
            }
            const context: InvestorExecutionContext = {
                ...snapshot,
                currentAssessment: { confidence: null, currentPosition: null },
                evidence,
                investorDefinitionId: member.investorDefinitionId,
                investorKey: member.investorKey,
                investorRevision: member.investorRevision,
                phase: outcome.phase,
            };
            const validation = validateInvestorExecutionOutcome(
                outcome,
                context,
                currentRevision.toString(),
            );
            if (validation.status === 'rejected') {
                throw new SessionGraphResultStaleError();
            }
        }
    }

    private async persistConversationDelta(
        repositories: SessionInteractionRepositories,
        userId: string,
        sessionId: string,
        persistedLength: number,
        conversation: ReadonlyArray<InvestorConversationTurn>,
    ): Promise<SessionEvent[]> {
        const created: SessionEvent[] = [];
        for (const turn of conversation.slice(persistedLength)) {
            const event = await repositories.events.create({
                actorId: turn.actor === 'founder' ? userId : turn.investorDefinitionId,
                actorType: turn.actor,
                content: turn.text,
                sessionId,
            });
            if (event === undefined) {
                throw new SessionNotFoundError();
            }
            created.push(event);
        }
        return created;
    }

    private async persistPositionChanges(
        repositories: SessionInteractionRepositories,
        state: SessionOrchestrationGraphState,
        allEvents: ReadonlyArray<SessionEvent>,
        persistedEvents: ReadonlyArray<SessionEvent>,
        newEvents: ReadonlyArray<SessionEvent>,
    ): Promise<PositionChange[]> {
        const changes = await repositories.positionChanges.listBySessionEventIds(
            persistedEvents.map(({ id }) => id),
        );
        const eventById = new Map(allEvents.map((event) => [event.id, event]));
        const currentByInvestor = new Map<string, InvestorPosition>();
        for (const change of changes) {
            const event = eventById.get(change.sessionEventId);
            if (event?.actorType === 'investor') {
                currentByInvestor.set(event.actorId, change.newPosition);
            }
        }

        const created: PositionChange[] = [];
        for (const outcome of Object.values(state.outcomes)) {
            if (outcome.status !== 'completed' || outcome.phase !== 'questioning') {
                continue;
            }
            const previous = currentByInvestor.get(outcome.investorDefinitionId);
            const next = outcome.proposal.assessment.currentPosition;
            if (previous === undefined || previous === next) {
                continue;
            }
            const event =
                [...newEvents]
                    .reverse()
                    .find(
                        (candidate) =>
                            candidate.actorType === 'investor' &&
                            candidate.actorId === outcome.investorDefinitionId,
                    ) ?? newEvents.find(({ actorType }) => actorType === 'founder');
            if (event === undefined) {
                continue;
            }
            const change = await repositories.positionChanges.create({
                changeReason: outcome.proposal.assessment.rationale,
                newPosition: next,
                previousPosition: previous,
                sessionEventId: event.id,
            });
            if (change !== undefined) {
                created.push(change);
                currentByInvestor.set(outcome.investorDefinitionId, next);
            }
        }
        return created;
    }

    private async persistDecisions(
        repositories: SessionInteractionRepositories,
        state: SessionOrchestrationGraphState,
        sessionId: string,
        allEvents: ReadonlyArray<SessionEvent>,
        persistedEvents: ReadonlyArray<SessionEvent>,
        newEvents: ReadonlyArray<SessionEvent>,
    ): Promise<Decision[]> {
        if (state.phase !== 'completed' && state.phase !== 'resolution') {
            return [];
        }

        const existingDecisions = await repositories.decisions.listBySessionEventIds(
            persistedEvents.map(({ id }) => id),
        );
        const decidedInvestors = new Set(
            existingDecisions.flatMap((decision) => {
                const event = allEvents.find(({ id }) => id === decision.sessionEventId);
                return event?.actorType === 'investor' ? [event.actorId] : [];
            }),
        );
        const created: Decision[] = [];
        for (const outcome of Object.values(state.outcomes)) {
            const proposal =
                outcome.status === 'completed' ? outcome.proposal : outcome.lastSuccessfulProposal;
            if (proposal === undefined || decidedInvestors.has(outcome.investorDefinitionId)) {
                continue;
            }
            const event =
                [...newEvents]
                    .reverse()
                    .find(
                        (candidate) =>
                            candidate.actorType === 'investor' &&
                            candidate.actorId === outcome.investorDefinitionId,
                    ) ??
                (await repositories.events.create({
                    actorId: outcome.investorDefinitionId,
                    actorType: 'investor',
                    content: null,
                    sessionId,
                }));
            if (event === undefined) {
                continue;
            }
            const decision = await repositories.decisions.create({
                outcome: proposal.assessment.currentPosition,
                rationale: proposal.assessment.rationale,
                sessionEventId: event.id,
            });
            if (decision !== undefined) {
                created.push(decision);
                decidedInvestors.add(outcome.investorDefinitionId);
            }
        }
        return created;
    }

    private async markPaused(
        userId: string,
        execution: SessionExecution,
        claimToken: string,
    ): Promise<void> {
        await this.unitOfWork.run(userId, async ({ executions }) => {
            await executions.updateStatus({
                claimToken,
                errorCode: 'session_graph_interrupted',
                expectedRevision: execution.revision,
                executionId: execution.id,
                status: 'paused',
            });
        });
    }

    private async markFailed(
        userId: string,
        execution: SessionExecution,
        errorCode: string,
        claimToken?: string,
    ): Promise<void> {
        await this.unitOfWork.run(userId, async ({ executions }) => {
            await executions.updateStatus({
                ...(claimToken === undefined ? {} : { claimToken }),
                errorCode,
                expectedRevision: execution.revision,
                executionId: execution.id,
                status: 'failed',
            });
        });
    }

    private async markStale(
        userId: string,
        execution: SessionExecution,
        claimToken: string,
    ): Promise<void> {
        await this.unitOfWork.run(userId, async ({ executions }) => {
            await executions.updateStatus({
                claimToken,
                errorCode: 'session_graph_result_stale',
                expectedRevision: execution.revision,
                executionId: execution.id,
                status: 'stale',
            });
        });
    }

    private async reusedResult(
        userId: string,
        sessionId: string,
        idempotencyKey: string,
    ): Promise<SessionInteractionCommandResult> {
        return this.unitOfWork.run(userId, async ({ executions, sessions }) => {
            const session = await sessions.findById(sessionId);
            if (session === undefined) {
                throw new SessionNotFoundError();
            }
            const execution = (await executions.listBySessionId(sessionId)).find(
                ({ idempotencyKey: key }) => key === idempotencyKey,
            );
            if (execution === undefined) {
                throw new SessionExecutionNotFoundError();
            }
            return { execution, graphState: null, session };
        });
    }

    private async findSession(
        repositories: SessionInteractionRepositories,
        sessionId: string,
        forUpdate: boolean,
    ): Promise<Session> {
        const session = forUpdate
            ? await repositories.sessions.findByIdForUpdate(sessionId)
            : await repositories.sessions.findById(sessionId);
        if (session === undefined) {
            throw new SessionNotFoundError();
        }
        return session;
    }

    private executionStatus(state: SessionOrchestrationGraphState): SessionExecution['status'] {
        if (state.phase === 'failed') {
            return 'failed';
        }
        if (state.phase === 'completed') {
            return 'completed';
        }
        if (state.phase === 'resolution') {
            if (state.resolution?.reason === 'time_expired') {
                return 'completed';
            }
            return Object.values(state.outcomes).some(
                (outcome) =>
                    outcome.status === 'completed' &&
                    outcome.proposal.assessment.currentPosition === 'offer',
            )
                ? 'awaiting_input'
                : 'completed';
        }
        return 'awaiting_input';
    }

    private failureCode(state: SessionOrchestrationGraphState): string | null | undefined {
        if (state.phase !== 'failed') {
            return null;
        }
        const failure = Object.values(state.outcomes).find(({ status }) => status === 'failed');
        return failure?.status === 'failed' ? failure.failure.code : 'session_graph_failed';
    }
}

function digest(input: Record<string, string>): string {
    return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}
