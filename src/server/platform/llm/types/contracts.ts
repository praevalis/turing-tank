export type ModelMessage =
    | {
          role: 'system' | 'user';
          content: string;
      }
    | {
          role: 'assistant';
          content: string | null;
          toolCalls?: ReadonlyArray<ModelToolCall>;
      }
    | {
          role: 'tool';
          toolCallId: string;
          content: string;
      };

/** Provider-facing JSON schema metadata for one structured model output. */
export interface ModelOutputDefinition {
    name: string;
    jsonSchema: Readonly<Record<string, unknown>>;
}

/** Provider-facing request for one model generation attempt. */
export interface ModelRequest {
    messages: ReadonlyArray<ModelMessage>;
    maxOutputTokens: number;
    output: ModelOutputDefinition;
}

export interface ModelToolDefinition {
    name: string;
    description: string;
    input: ModelOutputDefinition;
}

export interface ModelToolCall {
    id: string;
    name: string;
    arguments: unknown;
}

/** Provider-facing request for one model step that may return native tool calls. */
export interface ToolCallingModelRequest extends ModelRequest {
    tools: ReadonlyArray<ModelToolDefinition>;
}

/** Caller-owned validator paired with provider-facing structured output metadata. */
export interface ModelOutputContract<Value> extends ModelOutputDefinition {
    /**
     * Validates model output before the application can accept it.
     *
     * @param value Untrusted structured output.
     * @returns The application's typed value.
     * @throws When the output does not satisfy the caller's schema.
     */
    parse(value: unknown): Value;
}

/** Gateway request for one structured model invocation. */
export interface StructuredModelRequest<Value> extends ModelRequest {
    output: ModelOutputContract<Value>;
}

/** Gateway request for one structured model step that may return tool calls. */
export interface StructuredToolCallingModelRequest<Value> extends ToolCallingModelRequest {
    output: ModelOutputContract<Value>;
}
