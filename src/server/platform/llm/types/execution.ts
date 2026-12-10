export interface ModelUsage {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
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
