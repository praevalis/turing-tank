import { describe, expect, it, vi } from 'vitest';

import { createCapitalAndExecutionInvestor } from '@/server/investors/capital-and-execution';
import { capitalAndExecutionBehavior } from '@/server/investors/capital-and-execution/behavior';
import { CapitalAndExecutionInvestor } from '@/server/investors/capital-and-execution/investor';
import { CapitalAndExecutionPromptBuilder } from '@/server/investors/capital-and-execution/prompts';
import { calculateRunway } from '@/server/investors/capital-and-execution/tools/calculate-runway';
import { InvestorSubgraph } from '@/server/investors/execution';
import {
    createInvestorContext,
    createInvestorProposal,
    createModelGateway,
} from '@tests/fixtures/investors';

describe('capital-and-execution investor', () => {
    it('exposes the canonical investor contract and persona-specific tool', () => {
        const investor = createCapitalAndExecutionInvestor();

        expect(investor).toBeInstanceOf(CapitalAndExecutionInvestor);
        expect(investor.key).toBe('capital-and-execution');
        expect(investor.tools.map(({ definition }) => definition.name)).toEqual([
            'calculate_runway',
        ]);
    });

    it('builds prompts around traction, economics, runway, and execution', () => {
        const messages = createCapitalAndExecutionInvestor().buildMessages(
            createInvestorContext({
                conversation: [{ actor: 'founder', text: 'We have six months of cash.' }],
                investorKey: 'capital-and-execution',
            }),
        );

        expect(messages).toHaveLength(2);
        expect(messages[0]?.content).toEqual(expect.stringContaining('Traction quality'));
        expect(messages[0]?.content).toEqual(expect.stringContaining('Runway'));
        expect(messages[0]?.content).toEqual(expect.stringContaining('milestone-driven'));
        expect(messages[1]?.content).toEqual(
            expect.stringContaining('We have six months of cash.'),
        );
        expect(messages[1]?.content).not.toEqual(expect.stringContaining('session-id'));
    });

    it('delegates message construction to the prompt builder', () => {
        const promptBuilder = new CapitalAndExecutionPromptBuilder(capitalAndExecutionBehavior);
        const buildMessages = vi.spyOn(promptBuilder, 'buildMessages');
        const investor = new CapitalAndExecutionInvestor(promptBuilder);
        const context = createInvestorContext({ investorKey: 'capital-and-execution' });

        expect(investor.buildMessages(context)).toEqual(buildMessages.mock.results[0]?.value);
        expect(buildMessages).toHaveBeenCalledWith(context);
    });

    it('uses the behavior supplied to the prompt builder', () => {
        const messages = new CapitalAndExecutionPromptBuilder({
            ...capitalAndExecutionBehavior,
            thesis: 'Use the injected execution thesis.',
        }).buildMessages(createInvestorContext({ investorKey: 'capital-and-execution' }));

        expect(messages[0]?.content).toEqual(
            expect.stringContaining('Use the injected execution thesis.'),
        );
    });

    it('uses the runway tool through the shared investor subgraph', async () => {
        const modelGateway = createModelGateway();
        modelGateway.invokeToolStepMock
            .mockResolvedValueOnce({
                attempts: [],
                clientId: 'client-id',
                model: 'example-model',
                provider: 'example',
                toolCalls: [
                    {
                        arguments: {
                            fundraisingAmount: 50_000,
                            cashOnHand: 50_000,
                            currencyCode: 'USD',
                            monthlyOperatingExpenses: 15_000,
                            monthlyRevenue: 10_000,
                        },
                        id: 'runway-call',
                        name: 'calculate_runway',
                    },
                ],
                usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                value: undefined,
            })
            .mockResolvedValueOnce({
                attempts: [],
                clientId: 'client-id',
                model: 'example-model',
                provider: 'example',
                toolCalls: [],
                usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
                value: createInvestorProposal({
                    assessment: {
                        confidence: 0.6,
                        currentPosition: 'interested' as const,
                        rationale:
                            'The runway calculation connects capital to continued operation.',
                        summary: 'Runway can be assessed from explicit operating assumptions.',
                        supportingEvidence: [],
                    },
                }),
            });

        const graph = new InvestorSubgraph({
            investor: createCapitalAndExecutionInvestor(),
            modelGateway,
            tools: [],
        });
        const result = await graph.run(
            createInvestorContext({ investorKey: 'capital-and-execution' }),
            { userId: 'user-id' },
        );

        expect(result.assessment.currentPosition).toBe('interested');
        expect(modelGateway.invokeToolStepMock).toHaveBeenCalledTimes(2);
        expect(modelGateway.invokeToolStepMock.mock.calls[1]?.[0].messages.at(-1)).toEqual(
            expect.objectContaining({
                content: expect.stringContaining('"currentRunwayMonths":10'),
                role: 'tool',
            }),
        );
    });

    it('calculates current and post-fundraising runway from explicit assumptions', () => {
        expect(
            calculateRunway({
                fundraisingAmount: 50_000,
                cashOnHand: 50_000,
                currencyCode: 'USD',
                monthlyOperatingExpenses: 15_000,
                monthlyRevenue: 10_000,
            }),
        ).toEqual({
            assumptions: {
                fundraisingAmount: 50_000,
                cashOnHand: 50_000,
                currencyCode: 'USD',
                monthlyOperatingExpenses: 15_000,
                monthlyRevenue: 10_000,
            },
            method: 'runway',
            runway: {
                cashFlowStatus: 'burning',
                currentRunwayMonths: 10,
                monthlyNetBurn: 5_000,
                postFundraisingRunwayMonths: 20,
            },
        });
    });

    it('marks a non-burning plan without inventing a runway duration', () => {
        expect(
            calculateRunway({
                fundraisingAmount: 0,
                cashOnHand: 50_000,
                currencyCode: 'USD',
                monthlyOperatingExpenses: 10_000,
                monthlyRevenue: 12_000,
            }).runway,
        ).toEqual({
            cashFlowStatus: 'cash_generating',
            currentRunwayMonths: null,
            monthlyNetBurn: 0,
            postFundraisingRunwayMonths: null,
        });
    });
});
