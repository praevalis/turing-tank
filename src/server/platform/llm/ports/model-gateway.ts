import type { ModelResult, StructuredModelRequest } from '../types';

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
}
