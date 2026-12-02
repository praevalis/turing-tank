import { getModelConfig } from '@/server/platform/config';
import { logger } from '@/server/platform/logging';

import { FailoverModelGateway } from './adapters/failover-model-gateway';
import { GroqModelClient } from './adapters/groq-model-client';
import type { ModelClient } from './ports/model-client';
import type { ModelGateway } from './ports/model-gateway';

let gateway: ModelGateway | undefined;

/**
 * Returns process-scoped model access so per-client cooldowns survive individual requests.
 * Configuration and credentials remain server-only and are loaded on first use.
 * Cooldowns are local hints; provider limits remain authoritative across server instances.
 *
 * @returns The shared server model gateway.
 * @throws {ModelConfigurationInvalidError} When private model configuration is incomplete.
 */
export function getModelGateway(): ModelGateway {
    if (gateway === undefined) {
        const config = getModelConfig();
        const clients = config.clients.map((client): ModelClient => {
            switch (client.provider) {
                case 'groq':
                    return new GroqModelClient(client.id, client.model, client.apiKey);
            }
        });

        gateway = new FailoverModelGateway(
            clients,
            {
                maxAttempts: config.LLM_MAX_ATTEMPTS,
                attemptTimeoutMs: config.LLM_ATTEMPT_TIMEOUT_MS,
                totalTimeoutMs: config.LLM_TOTAL_TIMEOUT_MS,
                rateLimitCooldownMs: config.LLM_RATE_LIMIT_COOLDOWN_MS,
            },
            logger,
        );
    }

    return gateway;
}
