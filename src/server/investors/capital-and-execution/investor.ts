import type { BaseMessage } from '@langchain/core/messages';

import type {
    Investor,
    InvestorExecutionContext,
    InvestorTool,
} from '@/server/investors/execution';

import { capitalAndExecutionBehavior } from './behavior';
import { CapitalAndExecutionPromptBuilder } from './prompts';
import { createCalculateRunwayTool } from './tools/calculate-runway';

/** Concrete fundamentals-capital-and-execution implementation of the shared investor contract. */
export class CapitalAndExecutionInvestor implements Investor {
    public readonly key = 'capital-and-execution';
    public readonly tools: ReadonlyArray<InvestorTool> = [createCalculateRunwayTool()];

    private readonly promptBuilder: CapitalAndExecutionPromptBuilder;

    public constructor(
        promptBuilder: CapitalAndExecutionPromptBuilder = new CapitalAndExecutionPromptBuilder(
            capitalAndExecutionBehavior,
        ),
    ) {
        this.promptBuilder = promptBuilder;
    }

    /**
     * Delegates prompt construction to the fundamentals-capital-and-execution prompt builder.
     *
     * @param context Read-only execution context for the fundamentals-capital-and-execution investor.
     * @returns Model messages for the investor run.
     */
    public buildMessages(context: InvestorExecutionContext): ReadonlyArray<BaseMessage> {
        return this.promptBuilder.buildMessages(context);
    }
}

/**
 * Creates the stateless fundamentals-capital-and-execution investor implementation.
 *
 * @returns The shared investor contract implemented by the fundamentals-capital-and-execution investor.
 */
export function createCapitalAndExecutionInvestor(): Investor {
    return new CapitalAndExecutionInvestor();
}
