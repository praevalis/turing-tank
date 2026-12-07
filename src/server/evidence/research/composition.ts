import { getResearchConfig } from '@/server/platform/config';
import { logger } from '@/server/platform/logging';

import { BoundedResearchGateway } from './adapters/bounded-research-gateway';
import { TavilyResearchProvider } from './adapters/tavily-research-provider';
import type { ResearchGateway } from './ports/research-gateway';
import type { ResearchProvider } from './ports/research-provider';

let gateway: ResearchGateway | undefined;

/**
 * Returns process-scoped research access with server-only Tavily configuration.
 *
 * @returns The shared claim-scoped research gateway.
 * @throws {ResearchConfigurationInvalidError} When private research configuration is incomplete.
 */
export function getResearchGateway(): ResearchGateway {
    if (gateway === undefined) {
        const config = getResearchConfig();
        const providers = config.providers.map((providerConfig): ResearchProvider => {
            switch (providerConfig.provider) {
                case 'tavily':
                    return new TavilyResearchProvider(providerConfig.id, providerConfig.apiKey);
            }
        });

        gateway = new BoundedResearchGateway(
            providers,
            {
                budget: {
                    attemptTimeoutMs: config.RESEARCH_ATTEMPT_TIMEOUT_MS,
                    maxAttempts: config.RESEARCH_MAX_ATTEMPTS,
                    totalTimeoutMs: config.RESEARCH_TOTAL_TIMEOUT_MS,
                },
                maxClaimCharacters: config.RESEARCH_MAX_CLAIM_CHARACTERS,
                maxContentCharacters: config.RESEARCH_MAX_CONTENT_CHARACTERS,
                maxResults: config.RESEARCH_MAX_RESULTS,
                retryDelayMs: config.RESEARCH_RETRY_DELAY_MS,
            },
            logger,
        );
    }

    return gateway;
}
