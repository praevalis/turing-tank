import type { BaseMessage } from '@langchain/core/messages';

import type {
    Investor,
    InvestorExecutionContext,
    InvestorTool,
} from '@/server/investors/execution';

import { marketAndGrowthBehavior } from './behavior';
import { MarketAndGrowthPromptBuilder } from './prompts';
import { createCalculateMarketSizeTool } from './tools/calculate-market-size';

/** Concrete market-and-growth implementation of the shared investor contract. */
export class MarketAndGrowthInvestor implements Investor {
    public readonly key = 'market-and-growth';
    public readonly tools: ReadonlyArray<InvestorTool> = [createCalculateMarketSizeTool()];

    private readonly promptBuilder: MarketAndGrowthPromptBuilder;

    public constructor(
        promptBuilder: MarketAndGrowthPromptBuilder = new MarketAndGrowthPromptBuilder(
            marketAndGrowthBehavior,
        ),
    ) {
        this.promptBuilder = promptBuilder;
    }

    /**
     * Delegates prompt construction to the market-and-growth prompt builder.
     *
     * @param context Read-only execution context for the market-and-growth investor.
     * @returns Model messages for the investor run.
     */
    public buildMessages(context: InvestorExecutionContext): ReadonlyArray<BaseMessage> {
        return this.promptBuilder.buildMessages(context);
    }
}

/**
 * Creates the stateless market-and-growth investor implementation.
 *
 * @returns The shared investor contract implemented by the market-and-growth investor.
 */
export function createMarketAndGrowthInvestor(): Investor {
    return new MarketAndGrowthInvestor();
}
