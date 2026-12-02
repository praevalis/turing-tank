import { env } from 'node:process';

import { z } from 'zod';

import { ModelConfigurationInvalidError } from '@/server/platform/llm/errors';

// Client definitions arrive as JSON text, their decoded records are validated separately.
const modelEnvironmentSchema = z.object({
    LLM_CLIENTS: z.string().min(1),
    LLM_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(16).default(3),
    LLM_ATTEMPT_TIMEOUT_MS: z.coerce.number().int().min(1).max(120_000).default(20_000),
    LLM_TOTAL_TIMEOUT_MS: z.coerce.number().int().min(1).max(120_000).default(45_000),
    LLM_RATE_LIMIT_COOLDOWN_MS: z.coerce.number().int().min(1).max(86_400_000).default(60_000),
});

const modelClientDefinitionSchema = z
    .object({
        id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
        provider: z.literal('groq'),
        model: z.string().trim().min(1),
        credentialEnv: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
    })
    .strict();

export interface ModelClientConfig {
    id: string;
    provider: z.infer<typeof modelClientDefinitionSchema>['provider'];
    model: string;
    apiKey: string;
}

export type ModelConfig = Omit<z.infer<typeof modelEnvironmentSchema>, 'LLM_CLIENTS'> & {
    clients: ReadonlyArray<ModelClientConfig>;
};

let cachedModelConfig: ModelConfig | undefined;

/**
 * Validates environment settings and resolves the explicitly configured model clients.
 *
 * @param environment Server environment, including referenced client credentials.
 * @returns Ordered client configurations and validated execution settings.
 * @throws {ModelConfigurationInvalidError} Without exposing invalid values or credentials.
 */
export function parseModelConfig(environment: Record<string, string | undefined>): ModelConfig {
    try {
        const { LLM_CLIENTS, ...settings } = modelEnvironmentSchema.parse(environment);
        const clients = parseConfiguredClients(LLM_CLIENTS, environment);

        return {
            ...settings,
            clients,
        };
    } catch {
        // JSON and schema errors can include private values; expose only the safe failure code.
        throw new ModelConfigurationInvalidError();
    }
}

/**
 * Loads private model configuration on first use so unrelated operations need no LLM credentials.
 *
 * @returns Validated process-scoped model configuration.
 * @throws {ModelConfigurationInvalidError} When model settings or credentials are incomplete.
 */
export function getModelConfig(): ModelConfig {
    if (cachedModelConfig === undefined) {
        cachedModelConfig = parseModelConfig(env);
    }

    return cachedModelConfig;
}

/** Decodes client definitions, enforces distinct identities, and resolves credential references. */
function parseConfiguredClients(
    serializedClients: string,
    environment: Record<string, string | undefined>,
): ReadonlyArray<ModelClientConfig> {
    const decodedClients: unknown = JSON.parse(serializedClients);
    const definitions = z.array(modelClientDefinitionSchema).min(1).parse(decodedClients);
    const clientIds = new Set(definitions.map((definition) => definition.id));

    if (clientIds.size !== definitions.length) {
        throw new ModelConfigurationInvalidError();
    }

    return definitions.map((definition) => {
        const apiKey = environment[definition.credentialEnv]?.trim();

        if (!apiKey) {
            throw new ModelConfigurationInvalidError();
        }

        return {
            id: definition.id,
            provider: definition.provider,
            model: definition.model,
            apiKey,
        };
    });
}
