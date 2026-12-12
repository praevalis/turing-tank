import { MemorySaver } from '@langchain/langgraph';
import { describe, expect, it, vi } from 'vitest';

import {
    InvestorExecutionLimitError,
    type InvestorExecutionContext,
    type InvestorProposal,
} from '@/server/investors/execution';
import {
    SessionOrchestrationGraphRunner,
    PanelPreparation,
    type SessionInvestorExecutor,
    type SessionOrchestrationGraphDependencies,
    type SessionOrchestrationSnapshot,
    type PanelPreparationDependencies,
} from '@/server/orchestration';
import {
    createEvidenceRecord,
    createResearchResult,
    investorResearchScope,
} from '@tests/fixtures/investors';

const panel = [
    {
        investorDefinitionId: 'market-id',
        investorKey: 'market-and-growth',
        investorRevision: 1,
    },
    {
        investorDefinitionId: 'product-id',
        investorKey: 'product-technology-and-defensibility',
        investorRevision: 1,
    },
    {
        investorDefinitionId: 'capital-id',
        investorKey: 'capital-and-execution',
        investorRevision: 1,
    },
] as const;

describe('session orchestration graph', () => {
    it('rejects an empty panel before dispatching investigation', async () => {
        const run = vi.fn(async () => createProposal(null));
        const runner = createRunner({
            investors: new Map(panel.map(({ investorKey }) => [investorKey, { run }])),
        });

        await expect(
            runner.run({ context: { ...createSnapshot(), panel: [] } }, { userId: 'user-id' }),
        ).rejects.toMatchObject({ code: 'session_graph_input_invalid' });
        expect(run).not.toHaveBeenCalled();
    });

    it('rejects a panel with colliding definition IDs before starting investigation', async () => {
        const run = vi.fn(async () => createProposal(null));
        const runner = createRunner({
            investors: new Map(panel.map(({ investorKey }) => [investorKey, { run }])),
        });
        const snapshot = createSnapshot();
        await expect(
            runner.run(
                {
                    context: {
                        ...snapshot,
                        panel: panel.map((member) => ({
                            ...member,
                            investorDefinitionId: 'repeated-id',
                        })),
                    },
                },
                { userId: 'user-id' },
            ),
        ).rejects.toMatchObject({ code: 'session_graph_input_invalid' });
        expect(run).not.toHaveBeenCalled();
    });

    it('investigates the selected panel in parallel, including a replacement investor', async () => {
        const selected = [
            {
                investorDefinitionId: 'operations-id',
                investorKey: 'operations',
                investorRevision: 2,
            },
            panel[2],
            panel[0],
        ];
        const started = new Set<string>();
        const allStarted = Promise.withResolvers<void>();
        const run = vi.fn<SessionInvestorExecutor['run']>(async ({ investorDefinitionId }) => {
            started.add(investorDefinitionId);
            if (started.size === selected.length) {
                allStarted.resolve();
            }
            await allStarted.promise;
            return createProposal('What supports this claim?');
        });
        const unselected = vi.fn(async () => createProposal(null));
        const investors = new Map<string, SessionInvestorExecutor>(
            selected.map(({ investorKey }) => [investorKey, { run }]),
        );
        investors.set(panel[1].investorKey, { run: unselected });
        const runner = createRunner({ investors, checkpointer: new MemorySaver() });

        const result = await runner.run(
            { context: { ...createSnapshot(), panel: selected } },
            { userId: 'user-id' },
        );

        expect(started).toEqual(
            new Set(selected.map(({ investorDefinitionId }) => investorDefinitionId)),
        );
        expect(unselected).not.toHaveBeenCalled();
        expect(result.activeTurn?.investorDefinitionId).toBe('operations-id');
        expect(result.pendingTurns.map(({ investorDefinitionId }) => investorDefinitionId)).toEqual(
            ['capital-id', 'market-id'],
        );
    });

    it('records a proposal with an out-of-scope claim as an investigation failure', async () => {
        const run: SessionInvestorExecutor['run'] = async ({ investorKey }) => ({
            ...createProposal(null),
            researchRequests:
                investorKey === 'market-and-growth'
                    ? [{ claimId: 'unrelated-claim', rationale: 'Check this claim.' }]
                    : [],
        });
        const runner = createRunner({
            investors: new Map(panel.map(({ investorKey }) => [investorKey, { run }])),
        });

        const result = await runner.run({ context: createSnapshot() }, { userId: 'user-id' });

        expect(result.phase).toBe('failed');
        expect(result.outcomes['market-id']).toMatchObject({
            status: 'failed',
            failure: { code: 'investor_proposal_invalid', retryable: false },
        });
        expect(result.outcomes['product-id']?.status).toBe('completed');
        expect(result.outcomes['capital-id']?.status).toBe('completed');
    });

    it('accepts panel research requests once and shares the refreshed evidence on the next pass', async () => {
        const research = createResearchResult();
        const accepted = createEvidenceRecord();
        const outdated = {
            ...accepted,
            evidenceClaim: { ...accepted.evidenceClaim, claimId: 'outdated-claim-id' },
        };
        let persisted = false;
        const evidenceService = {
            acceptResearch: vi.fn<
                PanelPreparationDependencies['evidenceService']['acceptResearch']
            >(async () => {
                persisted = true;
                return { status: 'accepted', accepted: [accepted] };
            }),
            getSessionEvidence: vi.fn<
                PanelPreparationDependencies['evidenceService']['getSessionEvidence']
            >(async () => (persisted ? [accepted, outdated] : [])),
            researchClaim: vi.fn<PanelPreparationDependencies['evidenceService']['researchClaim']>(
                async () => ({ status: 'researched', result: research }),
            ),
        } satisfies PanelPreparationDependencies['evidenceService'];
        const selection = [
            { candidateIndex: 0, evidenceKind: 'fact', relationshipKind: 'supports' },
        ] as const;
        const run = vi.fn<SessionInvestorExecutor['run']>(async ({ phase }) => ({
            ...createProposal('What does the evidence show?'),
            researchRequests:
                phase === 'investigation'
                    ? [{ claimId: research.claimId, rationale: 'Check the market claim.' }]
                    : [],
        }));
        const runner = createRunner({
            checkpointer: new MemorySaver(),
            investors: new Map(panel.map(({ investorKey }) => [investorKey, { run }])),
            panelPreparation: new PanelPreparation({
                evidenceService,
                researchScope: investorResearchScope,
                selectCandidates: () => selection,
            }),
        });
        const runtime = { userId: 'user-id' };
        const config = { configurable: { thread_id: 'audit-evidence' } };
        await runner.run({ context: createSnapshot() }, runtime, config);

        expect(run.mock.calls.map(([context]) => context.evidence)).toEqual([[], [], []]);
        expect(run.mock.calls[0]?.[1]).toEqual(runtime);
        expect(evidenceService.researchClaim).toHaveBeenCalledExactlyOnceWith(
            'user-id',
            'session-id',
            'claim-id',
            investorResearchScope,
        );
        expect(evidenceService.acceptResearch).toHaveBeenCalledExactlyOnceWith('user-id', {
            sessionId: 'session-id',
            result: research,
            acceptedCandidates: selection,
        });

        for (const { investorDefinitionId } of panel) {
            await runner.run(
                {
                    command: 'founder_response',
                    respondingInvestorDefinitionId: investorDefinitionId,
                    founderResponse: 'The founder clarified the claim.',
                },
                runtime,
                config,
            );
        }
        const questioningEvidence = run.mock.calls
            .slice(3)
            .map(([context]) => context.evidence.map(({ evidenceItemId }) => evidenceItemId));
        expect(questioningEvidence).toEqual(Array(3).fill([accepted.evidenceItem.id]));
        expect(evidenceService.getSessionEvidence).toHaveBeenCalledTimes(3);
    });

    it('opens with the selected anchor and preserves action requests for investors still questioning', async () => {
        const run = vi.fn<SessionInvestorExecutor['run']>(async ({ investorKey, phase }) => {
            const proposal = createProposal('Ordinary question');
            if (investorKey === 'capital-and-execution') {
                return {
                    ...proposal,
                    interaction: {
                        ...proposal.interaction,
                        anchorChallenge: {
                            challenge: 'Opening question',
                            rationale: 'Test an assumption.',
                        },
                    },
                };
            }
            if (investorKey === 'market-and-growth') {
                return {
                    ...proposal,
                    assessment: { ...proposal.assessment, currentPosition: 'offer' },
                };
            }
            return {
                ...proposal,
                interaction: {
                    ...proposal.interaction,
                    followUp:
                        phase === 'investigation'
                            ? {
                                  type: 'request_founder_action',
                                  action: 'provide_metric',
                                  instruction: 'Provide the metric.',
                              }
                            : null,
                },
            };
        });
        const runner = createRunner({
            investors: new Map(panel.map(({ investorKey }) => [investorKey, { run }])),
        });
        const result = await runner.run({ context: createSnapshot() }, { userId: 'user-id' });
        expect(result.activeTurn).toMatchObject({
            investorDefinitionId: 'capital-id',
            interaction: { type: 'anchor_challenge' },
        });
        expect(result.conversation.at(-1)).toEqual({
            actor: 'investor',
            investorDefinitionId: 'capital-id',
            investorKey: 'capital-and-execution',
            text: 'Opening question',
        });
        expect(result.activeTurn?.interaction).not.toHaveProperty('targetInvestorKey');
        expect(result.pendingTurns).toMatchObject([
            {
                investorDefinitionId: 'product-id',
                interaction: { type: 'request_founder_action', action: 'provide_metric' },
            },
        ]);
    });

    it('runs investigation in parallel and resumes the responding investor from a checkpoint', async () => {
        const calls = new Map<string, number>();
        const investors = new Map<string, SessionInvestorExecutor>();

        for (const member of panel) {
            investors.set(member.investorKey, {
                run: vi.fn(async (context: InvestorExecutionContext) => {
                    calls.set(member.investorKey, (calls.get(member.investorKey) ?? 0) + 1);
                    const proposal = createProposal(
                        context.phase === 'questioning' &&
                            member.investorKey === 'market-and-growth'
                            ? null
                            : `Question from ${member.investorKey}`,
                    );
                    return {
                        ...proposal,
                        assessment: {
                            ...proposal.assessment,
                            confidence: member.investorKey === 'capital-and-execution' ? 0.9 : 0.6,
                        },
                    };
                }),
            });
        }

        const runner = createRunner({
            checkpointer: new MemorySaver(),
            investors,
        });
        const config = { configurable: { thread_id: 'session:execution' } };

        const first = await runner.run(
            { command: 'start', context: createSnapshot() },
            { userId: 'user-id' },
            config,
        );

        expect(first.phase).toBe('questioning');
        expect(first.activeTurn?.investorDefinitionId).toBe('market-id');
        expect(first.pendingTurns.map(({ investorDefinitionId }) => investorDefinitionId)).toEqual([
            'product-id',
            'capital-id',
        ]);

        const resumed = await runner.run(
            {
                command: 'founder_response',
                founderResponse: 'The founder supplied the requested evidence.',
                respondingInvestorDefinitionId: 'market-id',
            },
            { userId: 'user-id' },
            config,
        );

        expect(resumed.activeTurn?.investorDefinitionId).toBe('product-id');
        expect(resumed.outcomes['market-id']).toMatchObject({
            status: 'completed',
            proposal: { interaction: { followUp: null } },
        });
        expect(calls).toEqual(
            new Map([
                ['market-and-growth', 2],
                ['product-technology-and-defensibility', 1],
                ['capital-and-execution', 1],
            ]),
        );

        for (const [investorDefinitionId, expectedRound, expectedPendingIds] of [
            ['product-id', 0, []],
            ['capital-id', 1, ['product-id']],
        ] as const) {
            const result = await runner.run(
                {
                    command: 'founder_response',
                    founderResponse: 'Here is more evidence.',
                    respondingInvestorDefinitionId: investorDefinitionId,
                },
                { userId: 'user-id' },
                config,
            );
            expect(result.questioningRound).toBe(expectedRound);
            expect(result.activeTurn?.investorDefinitionId).toBe('capital-id');
            expect(
                result.pendingTurns.map(({ investorDefinitionId }) => investorDefinitionId),
            ).toEqual(expectedPendingIds);
        }
    });

    it('completes the session when every investor passes', async () => {
        const proposal = createProposal(null);
        const investors = new Map(
            panel.map(({ investorKey }) => [
                investorKey,
                {
                    run: async () => ({
                        ...proposal,
                        assessment: { ...proposal.assessment, currentPosition: 'pass' as const },
                    }),
                } satisfies SessionInvestorExecutor,
            ]),
        );
        const runner = createRunner({ investors });

        const result = await runner.run(
            { command: 'start', context: createSnapshot() },
            { userId: 'user-id' },
        );

        expect(result.activeTurn).toBeNull();
        expect(result.phase).toBe('completed');
        expect(result.resolution?.reason).toBe('all_pass');
    });

    it('retries the same unanswered questioning turn and preserves the last successful proposal', async () => {
        const proposal = createProposal('What evidence supports this claim?');
        const answer = 'Here is the supporting evidence.';
        const questioningCalls = vi.fn<(context: InvestorExecutionContext) => void>();
        const failQuestioning = () => {
            throw new InvestorExecutionLimitError('model_steps');
        };
        questioningCalls
            .mockImplementationOnce(failQuestioning)
            .mockImplementationOnce(failQuestioning);
        const investors = new Map(
            panel.map(({ investorKey }) => [
                investorKey,
                {
                    run: async (context) => {
                        if (context.phase === 'questioning') {
                            questioningCalls(context);
                        }
                        return proposal;
                    },
                } satisfies SessionInvestorExecutor,
            ]),
        );
        const runner = createRunner({
            checkpointer: new MemorySaver(),
            investors,
        });
        const config = { configurable: { thread_id: 'session:questioning-failure' } };

        await runner.run(
            { command: 'start', context: createSnapshot() },
            { userId: 'user-id' },
            config,
        );
        const result = await runner.run(
            {
                command: 'founder_response',
                founderResponse: answer,
                respondingInvestorDefinitionId: 'market-id',
            },
            { userId: 'user-id' },
            config,
        );

        expect(result.phase).toBe('failed');
        expect(result.outcomes['market-id']).toMatchObject({
            status: 'failed',
            lastSuccessfulProposal: proposal,
        });
        expect(result.activeTurn?.investorDefinitionId).toBe('market-id');
        expect(result.pendingResponse).toEqual({ investorDefinitionId: 'market-id', text: answer });

        await expect(
            runner.run(
                {
                    command: 'founder_response',
                    founderResponse: 'A replacement response submitted while execution has failed.',
                    respondingInvestorDefinitionId: 'market-id',
                },
                { userId: 'user-id' },
                config,
            ),
        ).rejects.toMatchObject({ code: 'session_graph_input_invalid' });

        const failedRetry = await runner.run({ command: 'retry' }, { userId: 'user-id' }, config);
        expect(failedRetry.outcomes['market-id']).toMatchObject({
            status: 'failed',
            lastSuccessfulProposal: proposal,
        });
        const retried = await runner.run({ command: 'retry' }, { userId: 'user-id' }, config);
        expect(retried.activeTurn?.investorDefinitionId).toBe('product-id');
        expect(retried.pendingResponse).toBeNull();
        expect(retried.outcomes['market-id']).not.toHaveProperty('lastSuccessfulProposal');
        expect(questioningCalls).toHaveBeenCalledTimes(3);
        expect(questioningCalls.mock.calls.map(([context]) => context.conversation)).toEqual([
            retried.conversation.slice(0, -1),
            retried.conversation.slice(0, -1),
            retried.conversation.slice(0, -1),
        ]);
        expect(retried.conversation.filter(({ actor }) => actor === 'founder')).toEqual([
            { actor: 'founder', text: answer },
        ]);
    });

    it('enters timeout resolution without treating questioning completion as session completion', async () => {
        const investors = new Map(
            panel.map((member) => [
                member.investorKey,
                {
                    run: vi.fn(async () => createProposal(`Question from ${member.investorKey}`)),
                } satisfies SessionInvestorExecutor,
            ]),
        );
        const runner = createRunner({
            checkpointer: new MemorySaver(),
            investors,
        });
        const config = { configurable: { thread_id: 'session:timeout' } };

        await expect(
            runner.run(
                { command: 'timeout', presentedDecisionInvestorIds: [] },
                { userId: 'user-id' },
                { configurable: { thread_id: 'unknown-thread' } },
            ),
        ).rejects.toMatchObject({ code: 'session_graph_input_invalid' });

        await runner.run(
            { command: 'start', context: createSnapshot('timeout-execution') },
            { userId: 'user-id' },
            config,
        );
        const timedOut = await runner.run(
            { command: 'timeout', presentedDecisionInvestorIds: ['product-id'] },
            { userId: 'user-id' },
            config,
        );

        expect(timedOut.phase).toBe('resolution');
        expect(timedOut.resolution).toEqual({
            pendingFinalDecisionInvestorIds: ['capital-id', 'market-id'],
            reason: 'time_expired',
        });
    });

    it.each([false, true])(
        'retries investigation with refreshed revision = %s',
        async (revised) => {
            const calls = new Map<string, number>();
            const investors = new Map<string, SessionInvestorExecutor>();

            for (const member of panel) {
                investors.set(member.investorKey, {
                    run: vi.fn(async () => {
                        const callCount = (calls.get(member.investorKey) ?? 0) + 1;
                        calls.set(member.investorKey, callCount);
                        if (member.investorKey === 'market-and-growth' && callCount === 1) {
                            throw new InvestorExecutionLimitError('model_steps');
                        }

                        return createProposal(`Question from ${member.investorKey}`);
                    }),
                });
            }

            const runner = createRunner({
                checkpointer: new MemorySaver(),
                investors,
            });
            const config = { configurable: { thread_id: 'session:retry' } };

            const failed = await runner.run(
                { command: 'start', context: createSnapshot('retry-execution') },
                { userId: 'user-id' },
                config,
            );
            expect(failed.phase).toBe('failed');

            const recovered = await runner.run(
                {
                    command: 'retry',
                    ...(revised && {
                        context: { ...createSnapshot('retry-execution'), sessionRevision: '1' },
                    }),
                },
                { userId: 'user-id' },
                config,
            );

            expect(recovered.phase).toBe('questioning');
            expect(calls).toEqual(
                new Map([
                    ['market-and-growth', 2],
                    ['product-technology-and-defensibility', revised ? 2 : 1],
                    ['capital-and-execution', revised ? 2 : 1],
                ]),
            );
            expect(
                Object.values(recovered.outcomes).map(
                    ({ inputSessionRevision }) => inputSessionRevision,
                ),
            ).toEqual(Array(3).fill(revised ? '1' : '0'));
        },
    );

    it('resumes an interrupted checkpoint without routing a recorded retry command', async () => {
        const attempts = new Map<string, number>();
        const investors = new Map<string, SessionInvestorExecutor>();

        for (const member of panel) {
            investors.set(member.investorKey, {
                run: async () => {
                    const attempt = (attempts.get(member.investorKey) ?? 0) + 1;
                    attempts.set(member.investorKey, attempt);
                    if (member.investorKey === 'market-and-growth' && attempt === 1) {
                        throw new Error('interrupted provider work');
                    }
                    return createProposal(`Question from ${member.investorKey}`);
                },
            });
        }

        const runner = createRunner({
            checkpointer: new MemorySaver(),
            investors,
        });
        const config = { configurable: { thread_id: 'session:interrupted' } };

        await expect(
            runner.run(
                { command: 'start', context: createSnapshot() },
                { userId: 'user-id' },
                config,
            ),
        ).rejects.toThrow('interrupted provider work');

        const checkpoint = await runner.getCheckpointState('session:interrupted');
        expect(checkpoint.next.length).toBeGreaterThan(0);

        const resumed = await runner.resume('session:interrupted', { userId: 'user-id' });
        expect(resumed.phase).toBe('questioning');
        expect(attempts.get('market-and-growth')).toBe(2);
    });
});

function createRunner(
    dependencies: Omit<SessionOrchestrationGraphDependencies, 'panelPreparation'> &
        Partial<Pick<SessionOrchestrationGraphDependencies, 'panelPreparation'>>,
): SessionOrchestrationGraphRunner {
    return new SessionOrchestrationGraphRunner({
        panelPreparation: { prepare: async () => ({ evidence: [] }) },
        ...dependencies,
    });
}

function createSnapshot(executionId = 'execution-id'): SessionOrchestrationSnapshot {
    return {
        claims: [
            {
                claimKind: 'market',
                claimText: 'The company serves a large market.',
                id: 'claim-id',
            },
        ],
        conversation: [],
        executionId,
        panel,
        pitch: {
            fundraisingAmount: '100000',
            fundraisingCurrency: 'USD',
            fundraisingUse: 'Hiring and distribution.',
            textInput: 'A short founder pitch.',
            valuationTerms: null,
        },
        sessionId: 'session-id',
        sessionRevision: '0',
    };
}

function createProposal(question: string | null): InvestorProposal {
    return {
        assessment: {
            confidence: 0.6,
            currentPosition: 'interested',
            rationale: 'The supplied context supports further assessment.',
            summary: 'The supplied context is available for assessment.',
            supportingEvidence: [],
        },
        interaction: {
            anchorChallenge: null,
            followUp:
                question === null
                    ? null
                    : {
                          question,
                          type: 'ask_founder',
                      },
        },
        researchRequests: [],
    };
}
