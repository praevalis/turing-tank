import type { ModelCapabilities, ModelRequest, ModelResponse } from '../types';

// TODO: Add explicit contracts for streaming and tool execution when implementing those capabilities.
/** A configured provider client for single-request model generation. */
export interface ModelClient {
    readonly id: string;
    readonly provider: string;
    readonly model: string;

    /**
     * Reports implemented adapter operations; the remote provider validates model compatibility.
     *
     * @returns Capabilities exposed by the adapter.
     */
    capabilities(): ModelCapabilities;

    /**
     * Performs one attempt without retries or exposure of provider bodies in errors.
     * Implementations translate expected transport and protocol failures only.
     *
     * @param request Provider-neutral generation input.
     * @param signal Cancellation covering the request and response-body consumption.
     * @returns Untrusted output with validated model attribution and usage.
     * @throws {ModelAttemptError} On a normalized provider failure with available safe metadata.
     */
    generate(request: ModelRequest, signal: AbortSignal): Promise<ModelResponse>;
}
