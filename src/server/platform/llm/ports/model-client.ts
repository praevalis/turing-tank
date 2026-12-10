import type {
    ModelCapabilities,
    ModelRequest,
    ModelResponse,
    ModelToolResponse,
    ToolCallingModelRequest,
} from '../types';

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

    /**
     * Performs one provider-native tool-calling step without retries.
     *
     * @param request Provider-neutral messages, tools, and final output definition.
     * @param signal Cancellation covering transport and response-body consumption.
     * @returns A final structured value or provider-native tool calls in neutral form.
     * @throws {ModelAttemptError} On a normalized provider failure.
     */
    generateToolStep(
        request: ToolCallingModelRequest,
        signal: AbortSignal,
    ): Promise<ModelToolResponse>;
}
