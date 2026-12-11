import { describe, expect, it, vi } from 'vitest';

import { InvestorSubgraph } from '@/server/investors/execution';
import { createMarketAndGrowthInvestor } from '@/server/investors/market-and-growth';
import { marketAndGrowthBehavior } from '@/server/investors/market-and-growth/behavior';
import { MarketAndGrowthInvestor } from '@/server/investors/market-and-growth/investor';
import { MarketAndGrowthPromptBuilder } from '@/server/investors/market-and-growth/prompts';
import { calculateMarketSize } from '@/server/investors/market-and-growth/tools/calculate-market-size';
import {
    createInvestorContext,
    createInvestorProposal,
    createModelGateway,
} from '@tests/fixtures/investors';

describe('market-and-growth investor', () => {
    it('exposes the canonical investor contract and market-specific tool', () => {
        const investor = createMarketAndGrowthInvestor();

        expect(investor).toBeInstanceOf(MarketAndGrowthInvestor);
        expect(investor.key).toBe('market-and-growth');
        expect(investor.tools.map(({ definition }) => definition.name)).toEqual([
            'calculate_market_size',
        ]);
    });

    it('builds prompts around market demand, distribution, and the current conversation', () => {
        const messages = createMarketAndGrowthInvestor().buildMessages(
            createInvestorContext({
                conversation: [{ actor: 'founder', text: 'We sell through local clinics.' }],
                investorKey: 'market-and-growth',
            }),
        );

        expect(messages).toHaveLength(2);
        expect(messages[0]?.content).toEqual(expect.stringContaining('Customer demand'));
        expect(messages[0]?.content).toEqual(expect.stringContaining('Distribution repeatability'));
        expect(messages[0]?.content).toEqual(expect.stringContaining('Known blind spots'));
        expect(messages[1]?.content).toEqual(
            expect.stringContaining('We sell through local clinics.'),
        );
        expect(messages[1]?.content).toEqual(expect.stringContaining('claim-id'));
        expect(messages[1]?.content).not.toEqual(expect.stringContaining('session-id'));
    });

    it('delegates message construction to the prompt builder', () => {
        const promptBuilder = new MarketAndGrowthPromptBuilder(marketAndGrowthBehavior);
        const buildMessages = vi.spyOn(promptBuilder, 'buildMessages');
        const investor = new MarketAndGrowthInvestor(promptBuilder);
        const context = createInvestorContext({ investorKey: 'market-and-growth' });

        expect(investor.buildMessages(context)).toEqual(buildMessages.mock.results[0]?.value);
        expect(buildMessages).toHaveBeenCalledWith(context);
    });

    it('uses the behavior supplied to the prompt builder', () => {
        const messages = new MarketAndGrowthPromptBuilder({
            ...marketAndGrowthBehavior,
            thesis: 'Use the injected market thesis.',
        }).buildMessages(createInvestorContext({ investorKey: 'market-and-growth' }));

        expect(messages[0]?.content).toEqual(
            expect.stringContaining('Use the injected market thesis.'),
        );
    });

    it('uses the market tool through the shared investor subgraph', async () => {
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
                            annualRevenuePerCustomer: 100,
                            currencyCode: 'USD',
                            obtainableCustomerPercentage: 5,
                            serviceableCustomerPercentage: 20,
                            totalPotentialCustomers: 1_000,
                        },
                        id: 'market-size-call',
                        name: 'calculate_market_size',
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
                            'The explicit market assumptions are useful but need validation.',
                        summary: 'The market estimate is available for assessment.',
                        supportingEvidence: [],
                    },
                }),
            });

        const graph = new InvestorSubgraph({
            investor: createMarketAndGrowthInvestor(),
            modelGateway,
            tools: [],
        });
        const result = await graph.run(
            createInvestorContext({ investorKey: 'market-and-growth' }),
            {
                userId: 'user-id',
            },
        );

        expect(result.assessment.currentPosition).toBe('interested');
        expect(modelGateway.invokeToolStepMock).toHaveBeenCalledTimes(2);
        expect(modelGateway.invokeToolStepMock.mock.calls[1]?.[0].messages.at(-1)).toEqual(
            expect.objectContaining({
                content: expect.stringContaining('"tam":100000'),
                role: 'tool',
            }),
        );
    });

    it('calculates TAM, SAM, and SOM from explicit assumptions', () => {
        expect(
            calculateMarketSize({
                annualRevenuePerCustomer: 1_200,
                currencyCode: 'USD',
                obtainableCustomerPercentage: 10,
                serviceableCustomerPercentage: 25,
                totalPotentialCustomers: 10_000,
            }),
        ).toEqual({
            assumptions: {
                annualRevenuePerCustomer: 1_200,
                currencyCode: 'USD',
                obtainableCustomerPercentage: 10,
                serviceableCustomerPercentage: 25,
                totalPotentialCustomers: 10_000,
            },
            marketSize: {
                sam: 3_000_000,
                som: 300_000,
                tam: 12_000_000,
            },
            method: 'tam_sam_som',
        });
    });

    it('keeps the maximum supported market calculation within safe cent precision', () => {
        const result = calculateMarketSize({
            annualRevenuePerCustomer: 1_000_000,
            currencyCode: 'USD',
            obtainableCustomerPercentage: 100,
            serviceableCustomerPercentage: 100,
            totalPotentialCustomers: 1_000_000,
        });

        expect(result.marketSize.tam).toBe(1_000_000_000_000);
        expect(Number.isSafeInteger(result.marketSize.tam * 100)).toBe(true);
    });
});
