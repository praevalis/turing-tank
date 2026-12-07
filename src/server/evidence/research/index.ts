export { getResearchGateway } from './composition';
export {
    ResearchAttemptError,
    ResearchConfigurationInvalidError,
    ResearchInternalFailureError,
    ResearchRequestInvalidError,
    ResearchUnavailableError,
} from './errors';
export type { ResearchAttemptDetails } from './errors';
export type { ResearchGateway } from './ports/research-gateway';
export type { ResearchProvider } from './ports/research-provider';
export type {
    ProviderResearchRequest,
    ProviderResearchResult,
    ResearchAttempt,
    ResearchAttemptOutcome,
    ResearchBudget,
    ResearchCandidate,
    ResearchFailureReason,
    ResearchGatewayOptions,
    ResearchRequest,
    ResearchResult,
    ResearchScope,
    ResearchSourceMetadata,
} from './types';
