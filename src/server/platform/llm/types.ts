export interface ModelMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface ModelOutputDefinition {
    name: string;
    jsonSchema: Readonly<Record<string, unknown>>;
}

export interface ModelRequest {
    messages: ReadonlyArray<ModelMessage>;
    maxOutputTokens: number;
    output: ModelOutputDefinition;
}

/** Caller-owned validation for model output. Adapters receive only the output definition. */
export interface ModelOutputSchema<Value> extends ModelOutputDefinition {
    /**
     * Validates model output before the application can accept it.
     *
     * @param value Untrusted structured output.
     * @returns The application's typed value.
     * @throws When the output does not satisfy the caller's schema.
     */
    parse(value: unknown): Value;
}

export interface StructuredModelRequest<Value> extends ModelRequest {
    output: ModelOutputSchema<Value>;
}

export interface ModelUsage {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
}

export interface ModelResponse {
    value: unknown;
    model: string;
    usage: ModelUsage;
}

export type ModelFailureReason =
    'rate_limited' | 'unavailable' | 'timeout' | 'invalid_response' | 'rejected';

export type ModelAttemptOutcome = 'success' | 'internal_failure' | ModelFailureReason;

export interface ModelFailureDetails {
    retryAfterMs?: number;
    usage?: ModelUsage;
    responseCleanupFailed?: boolean;
}

export interface ModelAttempt {
    clientId: string;
    provider: string;
    model: string;
    durationMs: number;
    outcome: ModelAttemptOutcome;
    usage?: ModelUsage;
    responseCleanupFailed?: boolean;
}

export interface ModelResult<Value> {
    value: Value;
    provider: string;
    model: string;
    clientId: string;
    usage: ModelUsage;
    attempts: ReadonlyArray<ModelAttempt>;
}

export interface ModelCapabilities {
    structuredOutput: boolean;
    streaming: boolean;
    toolCalling: boolean;
}

export interface ModelGatewayOptions {
    maxAttempts: number;
    attemptTimeoutMs: number;
    totalTimeoutMs: number;
    rateLimitCooldownMs: number;
}
