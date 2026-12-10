import { tool, type StructuredToolInterface, type ToolRuntime } from '@langchain/core/tools';
import { z } from 'zod';

import type { ModelOutputDefinition, ModelToolDefinition } from '@/server/platform/llm';

export interface InvestorTool {
    definition: ModelToolDefinition;
    tool: StructuredToolInterface;
}

export interface InvestorToolFactoryInput<
    Schema extends z.ZodObject<z.ZodRawShape>,
    Output,
    State = unknown,
    Context = unknown,
> {
    description: string;
    input: ModelOutputDefinition;
    name: string;
    schema: Schema;
    execute(
        input: z.output<Schema>,
        runtime: ToolRuntime<State, Context>,
    ): Promise<Output> | Output;
}

/** Creates one investor tool with the model and LangGraph representations it needs. */
export function createInvestorTool<
    Schema extends z.ZodObject<z.ZodRawShape>,
    Output,
    State = unknown,
    Context = unknown,
>(input: InvestorToolFactoryInput<Schema, Output, State, Context>): InvestorTool {
    const graphTool: StructuredToolInterface = tool(input.execute, {
        description: input.description,
        name: input.name,
        schema: input.schema,
    });

    return {
        definition: {
            description: input.description,
            input: input.input,
            name: input.name,
        },
        tool: graphTool,
    };
}
