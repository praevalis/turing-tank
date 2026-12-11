import { AIMessage, BaseMessage, ToolMessage } from '@langchain/core/messages';
import { type ToolRuntime } from '@langchain/core/tools';
import {
    Annotation,
    END,
    MessagesAnnotation,
    START,
    StateGraph,
    type BaseCheckpointSaver,
    type LangGraphRunnableConfig,
    type Runtime,
} from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';

import type { ModelGateway, ModelMessage, ModelToolCall } from '@/server/platform/llm';

import type { InvestorExecutionContext, InvestorSubgraphOptions } from './context';
import {
    InvestorExecutionConfigurationError,
    InvestorExecutionLimitError,
    InvestorKeyMismatchError,
    InvestorProposalInvalidError,
    InvestorToolCallInvalidError,
    InvestorToolNameConflictError,
} from './errors';
import type { Investor } from './investor';
import type { InvestorTool } from './investor-tool';
import type { InvestorProposal } from './proposal';
import { investorProposalOutput } from './proposal';

const investorGraphState = Annotation.Root({
    context: Annotation<InvestorExecutionContext>(),
    messages: MessagesAnnotation.spec.messages,
    modelStepCount: Annotation<number>({
        default: () => 0,
        reducer: (_current, update) => update,
    }),
    proposal: Annotation<InvestorProposal | null>({
        default: () => null,
        reducer: (_current, update) => update,
    }),
    toolCallCount: Annotation<number>({
        default: () => 0,
        reducer: (_current, update) => update,
    }),
});

const investorRuntimeContext = Annotation.Root({
    userId: Annotation<string>(),
});

export type InvestorRuntimeContext = typeof investorRuntimeContext.State;

type InvestorGraphState = typeof investorGraphState.State;
type InvestorGraphUpdate = typeof investorGraphState.Update;
type InvestorGraphRuntime = Runtime<typeof investorRuntimeContext.State>;
export type InvestorToolRuntime = ToolRuntime<
    InvestorGraphState,
    typeof investorRuntimeContext.State
>;

const defaultOptions: InvestorSubgraphOptions = {
    maxModelSteps: 4,
    maxOutputTokens: 2_000,
    maxToolCalls: 4,
};

type ModelRoute = (state: InvestorGraphState) => 'tools' | typeof END;
export type InvestorRunConfig = Omit<LangGraphRunnableConfig<InvestorRuntimeContext>, 'context'>;

export interface InvestorSubgraphRequest {
    investor: Investor;
    modelGateway: ModelGateway;
    options?: Partial<InvestorSubgraphOptions>;
    tools: ReadonlyArray<InvestorTool>;
}

/** Builds the reusable model/tool loop with run context supplied at invocation time. */
function composeGraph(
    callModel: (
        state: InvestorGraphState,
        runtime: InvestorGraphRuntime,
    ) => Promise<InvestorGraphUpdate>,
    routeAfterModel: ModelRoute,
    tools: ReadonlyArray<InvestorTool>,
    checkpointer: BaseCheckpointSaver | false | undefined,
) {
    const graph = new StateGraph(investorGraphState, investorRuntimeContext)
        .addNode('model', callModel)
        .addNode(
            'tools',
            new ToolNode(
                tools.map(({ tool }) => tool),
                { handleToolErrors: false },
            ),
        )
        .addEdge(START, 'model')
        .addConditionalEdges('model', routeAfterModel, ['tools', END])
        .addEdge('tools', 'model');

    return graph.compile(checkpointer === undefined ? {} : { checkpointer });
}

type CompiledInvestorGraph = ReturnType<typeof composeGraph>;

interface ValidatedModelToolCall extends ModelToolCall {
    arguments: Record<string, unknown>;
}

/** Reusable LangGraph execution kernel for one concrete investor implementation. */
export class InvestorSubgraph {
    private readonly graph: CompiledInvestorGraph;
    private readonly investor: Investor;
    private readonly modelGateway: ModelGateway;
    private readonly options: InvestorSubgraphOptions;
    private readonly tools: ReadonlyArray<InvestorTool>;

    public constructor(request: InvestorSubgraphRequest) {
        this.investor = request.investor;
        this.modelGateway = request.modelGateway;
        this.options = { ...defaultOptions, ...request.options };
        InvestorSubgraph.validateOptions(this.options);
        this.tools = [...request.tools, ...request.investor.tools];
        InvestorSubgraph.assertDistinctToolNames(this.tools);
        this.graph = composeGraph(
            this.callModel.bind(this),
            this.routeAfterModel.bind(this),
            this.tools,
            this.options.checkpointer,
        );
    }

    /** Executes one investor run with a trusted context and run-scoped dependencies. */
    public async run(
        context: InvestorExecutionContext,
        runtimeContext: InvestorRuntimeContext,
        config?: InvestorRunConfig,
    ): Promise<InvestorProposal> {
        this.assertInvestor(context);

        const state = await this.graph.invoke(
            {
                context,
                messages: [...this.investor.buildMessages(context)],
                modelStepCount: 0,
                proposal: null,
                toolCallCount: 0,
            },
            {
                ...config,
                context: runtimeContext,
            },
        );

        if (state.proposal === null) {
            throw new InvestorProposalInvalidError();
        }

        return state.proposal;
    }

    /** Exposes the compiled graph for orchestration streaming and checkpoint control. */
    public getGraph(): CompiledInvestorGraph {
        return this.graph;
    }

    private assertInvestor(context: InvestorExecutionContext): void {
        if (this.investor.key !== context.investorKey) {
            throw new InvestorKeyMismatchError();
        }
    }

    private async callModel(state: InvestorGraphState): Promise<InvestorGraphUpdate> {
        if (state.modelStepCount >= this.options.maxModelSteps) {
            throw new InvestorExecutionLimitError('model_steps');
        }

        const result = await this.modelGateway.invokeToolStep({
            maxOutputTokens: this.options.maxOutputTokens,
            messages: toModelMessages(state.messages),
            output: investorProposalOutput,
            tools: this.tools.map(({ definition }) => definition),
        });
        const modelStepCount = state.modelStepCount + 1;

        if (result.toolCalls.length > 0) {
            const validatedToolCalls = this.validateToolCalls(result.toolCalls, state);

            return {
                messages: [toAssistantToolCallMessage(validatedToolCalls)],
                modelStepCount,
                toolCallCount: state.toolCallCount + validatedToolCalls.length,
            };
        }

        if (result.value === undefined) {
            throw new InvestorProposalInvalidError();
        }

        this.assertValidProposal(result.value, state.context);

        return {
            messages: [new AIMessage({ content: JSON.stringify(result.value) })],
            modelStepCount,
            proposal: result.value,
        };
    }

    private routeAfterModel(state: InvestorGraphState): 'tools' | typeof END {
        const lastMessage = state.messages.at(-1);
        if (!(lastMessage instanceof AIMessage) || (lastMessage.tool_calls ?? []).length === 0) {
            return END;
        }

        return 'tools';
    }

    private static validateOptions(options: InvestorSubgraphOptions): void {
        const limits = [options.maxModelSteps, options.maxToolCalls, options.maxOutputTokens];

        if (limits.some((value) => !Number.isInteger(value) || value < 1)) {
            throw new InvestorExecutionConfigurationError();
        }
    }

    private static assertDistinctToolNames(tools: ReadonlyArray<InvestorTool>): void {
        const names = new Set<string>();

        for (const tool of tools) {
            if (names.has(tool.definition.name)) {
                throw new InvestorToolNameConflictError();
            }

            names.add(tool.definition.name);
        }
    }

    private validateToolCalls(
        toolCalls: ReadonlyArray<ModelToolCall>,
        state: InvestorGraphState,
    ): ReadonlyArray<ValidatedModelToolCall> {
        const knownNames = new Set(this.tools.map(({ definition }) => definition.name));

        if (state.toolCallCount + toolCalls.length > this.options.maxToolCalls) {
            throw new InvestorExecutionLimitError('tool_calls');
        }

        const validatedToolCalls: ValidatedModelToolCall[] = [];

        for (const toolCall of toolCalls) {
            if (
                toolCall.id.trim().length === 0 ||
                toolCall.name.trim().length === 0 ||
                !knownNames.has(toolCall.name) ||
                !isRecord(toolCall.arguments)
            ) {
                throw new InvestorToolCallInvalidError();
            }

            validatedToolCalls.push({
                arguments: toolCall.arguments,
                id: toolCall.id,
                name: toolCall.name,
            });
        }

        return validatedToolCalls;
    }

    /** Ensures the model only references the claims, panel, and evidence in its context. */
    private assertValidProposal(
        proposal: InvestorProposal,
        context: InvestorExecutionContext,
    ): void {
        const currentClaims = new Set(context.claims.map(({ id }) => id));
        if (proposal.researchRequests.some(({ claimId }) => !currentClaims.has(claimId))) {
            throw new InvestorProposalInvalidError();
        }

        const availableEvidence = new Set(
            context.evidence.map(({ evidenceItemId }) => evidenceItemId),
        );

        if (
            proposal.assessment.supportingEvidence.some(
                ({ evidenceItemId }) => !availableEvidence.has(evidenceItemId),
            )
        ) {
            throw new InvestorProposalInvalidError();
        }

        const targetInvestorKey = proposal.interaction.anchorChallenge?.targetInvestorKey;
        if (
            targetInvestorKey !== null &&
            targetInvestorKey !== undefined &&
            !context.panel.some(
                ({ investorKey }) =>
                    investorKey === targetInvestorKey && investorKey !== context.investorKey,
            )
        ) {
            throw new InvestorProposalInvalidError();
        }
    }
}

function toAssistantToolCallMessage(toolCalls: ReadonlyArray<ValidatedModelToolCall>): AIMessage {
    return new AIMessage({
        content: '',
        tool_calls: toolCalls.map((toolCall) => ({
            args: toolCall.arguments,
            id: toolCall.id,
            name: toolCall.name,
            type: 'tool_call',
        })),
    });
}

/** Converts LangGraph messages into the provider-neutral model gateway contract. */
function toModelMessages(messages: ReadonlyArray<BaseMessage>): ReadonlyArray<ModelMessage> {
    return messages.map((message) => {
        if (message.type === 'system') {
            return { content: toText(message.content), role: 'system' };
        }

        if (message.type === 'human') {
            return { content: toText(message.content), role: 'user' };
        }

        if (message instanceof AIMessage) {
            return {
                content: toText(message.content),
                role: 'assistant',
                ...(message.tool_calls === undefined || message.tool_calls.length === 0
                    ? {}
                    : { toolCalls: toModelToolCalls(message.tool_calls) }),
            };
        }

        if (message instanceof ToolMessage) {
            return {
                content: toText(message.content),
                role: 'tool',
                toolCallId: message.tool_call_id,
            };
        }

        throw new InvestorToolCallInvalidError();
    });
}

function toModelToolCalls(
    toolCalls: ReadonlyArray<{
        args: unknown;
        id?: string;
        name: string;
    }>,
): ReadonlyArray<ModelToolCall> {
    return toolCalls.map((toolCall) => {
        if (toolCall.id === undefined || !isRecord(toolCall.args)) {
            throw new InvestorToolCallInvalidError();
        }

        return {
            arguments: toolCall.args,
            id: toolCall.id,
            name: toolCall.name,
        };
    });
}

function toText(content: BaseMessage['content']): string {
    return typeof content === 'string' ? content : (JSON.stringify(content) ?? '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
