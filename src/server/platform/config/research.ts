import { env } from 'node:process';

import { z } from 'zod';

import { ResearchConfigurationInvalidError } from '@/server/evidence/research/errors';

const researchEnvironmentSchema = z.object({
    RESEARCH_ATTEMPT_TIMEOUT_MS: z.coerce.number().int().min(1).max(120_000).default(15_000),
    RESEARCH_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(2),
    RESEARCH_MAX_CLAIM_CHARACTERS: z.coerce.number().int().min(1).max(4_000).default(2_000),
    RESEARCH_MAX_CONTENT_CHARACTERS: z.coerce.number().int().min(1).max(100_000).default(12_000),
    RESEARCH_MAX_RESULTS: z.coerce.number().int().min(1).max(20).default(5),
    RESEARCH_RETRY_DELAY_MS: z.coerce.number().int().min(0).max(10_000).default(250),
    RESEARCH_TOTAL_TIMEOUT_MS: z.coerce.number().int().min(1).max(120_000).default(30_000),
    RESEARCH_PROVIDERS: z.string().min(1),
});

const researchProviderDefinitionSchema = z
    .object({
        credentialEnv: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
        id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
        provider: z.literal('tavily'),
    })
    .strict();

export interface ResearchProviderConfig {
    id: string;
    provider: z.infer<typeof researchProviderDefinitionSchema>['provider'];
    apiKey: string;
}

export type ResearchConfig = Omit<
    z.infer<typeof researchEnvironmentSchema>,
    'RESEARCH_PROVIDERS'
> & {
    providers: ReadonlyArray<ResearchProviderConfig>;
};

let cachedResearchConfig: ResearchConfig | undefined;

/**
 * Validates private Tavily and research execution settings.
 *
 * @param environment Server environment containing the Tavily credential.
 * @returns Validated research configuration without exposing the credential in errors.
 * @throws {ResearchConfigurationInvalidError} When research configuration is incomplete.
 */
export function parseResearchConfig(
    environment: Record<string, string | undefined>,
): ResearchConfig {
    try {
        const { RESEARCH_PROVIDERS, ...settings } = researchEnvironmentSchema.parse(environment);
        const providers = parseConfiguredProviders(RESEARCH_PROVIDERS, environment);

        return { ...settings, providers };
    } catch {
        throw new ResearchConfigurationInvalidError();
    }
}

/**
 * Loads private research configuration on first use.
 *
 * @returns Validated process-scoped research configuration.
 * @throws {ResearchConfigurationInvalidError} When research configuration is incomplete.
 */
export function getResearchConfig(): ResearchConfig {
    if (cachedResearchConfig === undefined) {
        cachedResearchConfig = parseResearchConfig({
            RESEARCH_ATTEMPT_TIMEOUT_MS: env.RESEARCH_ATTEMPT_TIMEOUT_MS,
            RESEARCH_MAX_ATTEMPTS: env.RESEARCH_MAX_ATTEMPTS,
            RESEARCH_MAX_CLAIM_CHARACTERS: env.RESEARCH_MAX_CLAIM_CHARACTERS,
            RESEARCH_MAX_CONTENT_CHARACTERS: env.RESEARCH_MAX_CONTENT_CHARACTERS,
            RESEARCH_MAX_RESULTS: env.RESEARCH_MAX_RESULTS,
            RESEARCH_PROVIDERS: env.RESEARCH_PROVIDERS,
            RESEARCH_RETRY_DELAY_MS: env.RESEARCH_RETRY_DELAY_MS,
            RESEARCH_TOTAL_TIMEOUT_MS: env.RESEARCH_TOTAL_TIMEOUT_MS,
        });
    }

    return cachedResearchConfig;
}

/** Decodes provider definitions, enforces distinct identities, and resolves credentials. */
function parseConfiguredProviders(
    serializedProviders: string,
    environment: Record<string, string | undefined>,
): ReadonlyArray<ResearchProviderConfig> {
    const decodedProviders: unknown = JSON.parse(serializedProviders);
    const definitions = z.array(researchProviderDefinitionSchema).min(1).parse(decodedProviders);
    const providerIds = new Set(definitions.map((definition) => definition.id));

    if (providerIds.size !== definitions.length) {
        throw new ResearchConfigurationInvalidError();
    }

    return definitions.map((definition) => {
        const apiKey = environment[definition.credentialEnv]?.trim();

        if (!apiKey) {
            throw new ResearchConfigurationInvalidError();
        }

        return {
            apiKey,
            id: definition.id,
            provider: definition.provider,
        };
    });
}
