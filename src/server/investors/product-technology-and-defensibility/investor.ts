import type { BaseMessage } from '@langchain/core/messages';

import type {
    Investor,
    InvestorExecutionContext,
    InvestorTool,
} from '@/server/investors/execution';

import { productTechnologyAndDefensibilityBehavior } from './behavior';
import { ProductTechnologyAndDefensibilityPromptBuilder } from './prompts';
import { createCalculateSwitchingCostTool } from './tools/calculate-switching-cost';

/** Concrete product-technology-and-defensibility implementation of the shared investor contract. */
export class ProductTechnologyAndDefensibilityInvestor implements Investor {
    public readonly key = 'product-technology-and-defensibility';
    public readonly tools: ReadonlyArray<InvestorTool> = [createCalculateSwitchingCostTool()];

    private readonly promptBuilder: ProductTechnologyAndDefensibilityPromptBuilder;

    public constructor(
        promptBuilder: ProductTechnologyAndDefensibilityPromptBuilder = new ProductTechnologyAndDefensibilityPromptBuilder(
            productTechnologyAndDefensibilityBehavior,
        ),
    ) {
        this.promptBuilder = promptBuilder;
    }

    /**
     * Delegates prompt construction to the product-technology-and-defensibility prompt builder.
     *
     * @param context Read-only execution context for the product-technology-and-defensibility investor.
     * @returns Model messages for the investor run.
     */
    public buildMessages(context: InvestorExecutionContext): ReadonlyArray<BaseMessage> {
        return this.promptBuilder.buildMessages(context);
    }
}

/**
 * Creates the stateless product-technology-and-defensibility investor implementation.
 *
 * @returns The shared investor contract implemented by the product-technology-and-defensibility investor.
 */
export function createProductTechnologyAndDefensibilityInvestor(): Investor {
    return new ProductTechnologyAndDefensibilityInvestor();
}
