import type {
    ModelResult,
    ModelToolResult,
    StructuredModelRequest,
    StructuredToolCallingModelRequest,
} from '../types';

/** Application-owned model access, independent of prompts, pitches, and investor policy. */
export interface ModelGateway {
    /**
     * Invokes configured model clients and validates output within the execution budget.
     *
     * @param request Messages and the caller-owned output schema.
     * @returns Typed output, provider attribution, usage, and safe attempt metadata.
     * @throws {ModelUnavailableError} When no available client completes generation.
     * @throws {ModelInternalFailureError} When an unexpected internal fault stops invocation.
     */
    invoke<Value>(request: StructuredModelRequest<Value>): Promise<ModelResult<Value>>;

    /**
     * Invokes one bounded provider-native tool-calling step and validates a final value.
     * LangGraph coordinates subsequent tool calls and model steps.
     *
     * @param request Messages, tools, token budget, and final output contract.
     * @returns Typed final output or neutral tool calls with safe attribution.
     */
    invokeToolStep<Value>(
        request: StructuredToolCallingModelRequest<Value>,
    ): Promise<ModelToolResult<Value>>;
}
