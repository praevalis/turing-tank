import type { ModelToolCall } from './contracts';
import type { ModelAttempt, ModelUsage } from './execution';

/** Provider response before caller-owned output validation. */
export interface ModelResponse {
    value: unknown;
    model: string;
    usage: ModelUsage;
}

/** Provider response for one tool-capable model step before caller-owned validation. */
export interface ModelToolResponse {
    value: unknown | undefined;
    toolCalls: ReadonlyArray<ModelToolCall>;
    model: string;
    usage: ModelUsage;
}

/** Gateway result after validating a final structured model value. */
export interface ModelResult<Value> {
    value: Value;
    provider: string;
    model: string;
    clientId: string;
    usage: ModelUsage;
    attempts: ReadonlyArray<ModelAttempt>;
}

/** Gateway result for one tool-capable model step. */
export interface ModelToolResult<Value> {
    value: Value | undefined;
    toolCalls: ReadonlyArray<ModelToolCall>;
    provider: string;
    model: string;
    clientId: string;
    usage: ModelUsage;
    attempts: ReadonlyArray<ModelAttempt>;
}
