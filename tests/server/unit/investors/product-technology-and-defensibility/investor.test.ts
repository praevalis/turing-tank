import { describe, expect, it, vi } from 'vitest';

import { InvestorSubgraph } from '@/server/investors/execution';
import { createProductTechnologyAndDefensibilityInvestor } from '@/server/investors/product-technology-and-defensibility';
import { productTechnologyAndDefensibilityBehavior } from '@/server/investors/product-technology-and-defensibility/behavior';
import { ProductTechnologyAndDefensibilityInvestor } from '@/server/investors/product-technology-and-defensibility/investor';
import { ProductTechnologyAndDefensibilityPromptBuilder } from '@/server/investors/product-technology-and-defensibility/prompts';
import { calculateSwitchingCost } from '@/server/investors/product-technology-and-defensibility/tools/calculate-switching-cost';
import {
    createInvestorContext,
    createInvestorProposal,
    createModelGateway,
} from '@tests/fixtures/investors';

describe('product-technology-and-defensibility investor', () => {
    it('exposes the canonical investor contract and persona-specific tool', () => {
        const investor = createProductTechnologyAndDefensibilityInvestor();

        expect(investor).toBeInstanceOf(ProductTechnologyAndDefensibilityInvestor);
        expect(investor.key).toBe('product-technology-and-defensibility');
        expect(investor.tools.map(({ definition }) => definition.name)).toEqual([
            'calculate_switching_cost',
        ]);
    });

    it('builds prompts around feasibility, differentiation, and replaceability', () => {
        const messages = createProductTechnologyAndDefensibilityInvestor().buildMessages(
            createInvestorContext({
                conversation: [{ actor: 'founder', text: 'Customers depend on our workflow.' }],
                investorKey: 'product-technology-and-defensibility',
            }),
        );

        expect(messages).toHaveLength(2);
        expect(messages[0]?.content).toEqual(expect.stringContaining('Product feasibility'));
        expect(messages[0]?.content).toEqual(expect.stringContaining('Replaceability'));
        expect(messages[0]?.content).toEqual(
            expect.stringContaining('technology is central to the customer promise'),
        );
        expect(messages[1]?.content).toEqual(
            expect.stringContaining('Customers depend on our workflow.'),
        );
        expect(messages[1]?.content).not.toEqual(expect.stringContaining('session-id'));
    });

    it('delegates message construction to the prompt builder', () => {
        const promptBuilder = new ProductTechnologyAndDefensibilityPromptBuilder(
            productTechnologyAndDefensibilityBehavior,
        );
        const buildMessages = vi.spyOn(promptBuilder, 'buildMessages');
        const investor = new ProductTechnologyAndDefensibilityInvestor(promptBuilder);
        const context = createInvestorContext({
            investorKey: 'product-technology-and-defensibility',
        });

        expect(investor.buildMessages(context)).toEqual(buildMessages.mock.results[0]?.value);
        expect(buildMessages).toHaveBeenCalledWith(context);
    });

    it('uses the behavior supplied to the prompt builder', () => {
        const messages = new ProductTechnologyAndDefensibilityPromptBuilder({
            ...productTechnologyAndDefensibilityBehavior,
            thesis: 'Use the injected product thesis.',
        }).buildMessages(
            createInvestorContext({ investorKey: 'product-technology-and-defensibility' }),
        );

        expect(messages[0]?.content).toEqual(
            expect.stringContaining('Use the injected product thesis.'),
        );
    });

    it('uses the switching-cost tool through the shared investor subgraph', async () => {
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
                            annualAlternativeCost: 20_000,
                            currencyCode: 'USD',
                            dataMigrationCost: 10_000,
                            downtimeCost: 5_000,
                            migrationCost: 15_000,
                            trainingCost: 5_000,
                        },
                        id: 'switching-cost-call',
                        name: 'calculate_switching_cost',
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
                            'The explicit replacement-cost assumptions support further analysis.',
                        summary: 'Switching friction can be assessed from explicit assumptions.',
                        supportingEvidence: [],
                    },
                }),
            });

        const graph = new InvestorSubgraph({
            investor: createProductTechnologyAndDefensibilityInvestor(),
            modelGateway,
            tools: [],
        });
        const result = await graph.run(
            createInvestorContext({ investorKey: 'product-technology-and-defensibility' }),
            { userId: 'user-id' },
        );

        expect(result.assessment.currentPosition).toBe('interested');
        expect(modelGateway.invokeToolStepMock).toHaveBeenCalledTimes(2);
        expect(modelGateway.invokeToolStepMock.mock.calls[1]?.[0].messages.at(-1)).toEqual(
            expect.objectContaining({
                content: expect.stringContaining('"total":35000'),
                role: 'tool',
            }),
        );
    });

    it('calculates switching cost from explicit assumptions', () => {
        expect(
            calculateSwitchingCost({
                annualAlternativeCost: 20_000,
                currencyCode: 'USD',
                dataMigrationCost: 10_000,
                downtimeCost: 5_000,
                migrationCost: 15_000,
                trainingCost: 5_000,
            }),
        ).toEqual({
            assumptions: {
                annualAlternativeCost: 20_000,
                currencyCode: 'USD',
                dataMigrationCost: 10_000,
                downtimeCost: 5_000,
                migrationCost: 15_000,
                trainingCost: 5_000,
            },
            method: 'switching_cost',
            switchingCost: {
                annualAlternativeCost: 20_000,
                ratioToAnnualAlternativeCost: 1.75,
                total: 35_000,
            },
        });
    });
});
