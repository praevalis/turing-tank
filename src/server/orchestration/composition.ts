import { createEvidenceApplication } from '@/server/evidence/composition';
import { createCapitalAndExecutionInvestor } from '@/server/investors/capital-and-execution';
import { InvestorSubgraph } from '@/server/investors/execution';
import { createMarketAndGrowthInvestor } from '@/server/investors/market-and-growth';
import { createProductTechnologyAndDefensibilityInvestor } from '@/server/investors/product-technology-and-defensibility';
import { createResearchClaimTool } from '@/server/investors/tools';
import { getResearchConfig, getServerConfig } from '@/server/platform/config';
import { createDatabaseClient } from '@/server/platform/database';
import { getModelGateway } from '@/server/platform/llm';
import type { SessionsDatabase } from '@/server/sessions/persistence/database';

import { SessionInteractionOrchestrator } from './application/session-interaction-orchestrator';
import { EvidenceResearchCapability } from './execution/evidence-research-capability';
import { SessionOrchestrationGraphRunner } from './graph/runner';
import { PanelPreparation } from './panel/preparation';
import { createSessionCheckpointer } from './persistence/checkpoint';
import { KyselySessionInteractionUnitOfWork } from './persistence/session-interaction-unit-of-work';

export interface SessionInteractionApplication {
    close(): Promise<void>;
    service: SessionInteractionOrchestrator;
}

/** Composes graph-backed session interaction and its cross-module collaborators. */
export function createSessionInteractionApplication(
    databaseUrl?: string,
): SessionInteractionApplication {
    const config = getServerConfig();
    const researchConfig = getResearchConfig();
    const resolvedDatabaseUrl = databaseUrl ?? config.DATABASE_URL;
    const database = createDatabaseClient<SessionsDatabase>(resolvedDatabaseUrl);
    const evidenceApplication = createEvidenceApplication(resolvedDatabaseUrl);
    const checkpointer = createSessionCheckpointer(resolvedDatabaseUrl);
    const research = new EvidenceResearchCapability({
        evidenceService: evidenceApplication.service,
        researchScope: {
            excludeDomains: [],
            includeDomains: [],
            maxContentCharacters: researchConfig.RESEARCH_MAX_CONTENT_CHARACTERS,
            maxResults: researchConfig.RESEARCH_MAX_RESULTS,
        },
    });
    const researchTool = createResearchClaimTool({ research });
    const modelGateway = getModelGateway();
    const investors = [
        createMarketAndGrowthInvestor(),
        createProductTechnologyAndDefensibilityInvestor(),
        createCapitalAndExecutionInvestor(),
    ].map(
        (investor) =>
            [
                investor.key,
                new InvestorSubgraph({
                    investor,
                    modelGateway,
                    tools: [researchTool],
                }),
            ] as const,
    );
    const runner = new SessionOrchestrationGraphRunner({
        checkpointer,
        investors: new Map(investors),
        panelPreparation: new PanelPreparation({
            evidenceService: evidenceApplication.service,
            researchScope: {
                excludeDomains: [],
                includeDomains: [],
                maxContentCharacters: researchConfig.RESEARCH_MAX_CONTENT_CHARACTERS,
                maxResults: researchConfig.RESEARCH_MAX_RESULTS,
            },
            // Candidate acceptance remains an application policy; the initial policy is conservative.
            selectCandidates: () => [],
        }),
    });

    return {
        close: async () => {
            await Promise.all([
                database.destroy(),
                evidenceApplication.close(),
                checkpointer.end(),
            ]);
        },
        service: new SessionInteractionOrchestrator(
            new KyselySessionInteractionUnitOfWork(database),
            runner,
            config.SESSION_EXECUTION_LEASE_SECONDS,
        ),
    };
}
