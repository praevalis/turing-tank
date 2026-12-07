export interface ResearchScope {
    maxResults: number;
    maxContentCharacters: number;
    includeDomains: ReadonlyArray<string>;
    excludeDomains: ReadonlyArray<string>;
}

export interface ResearchRequest {
    claimId: string;
    claimText: string;
    scope: ResearchScope;
}

export interface ProviderResearchRequest {
    query: string;
    maxResults: number;
    maxContentCharacters: number;
    includeDomains: ReadonlyArray<string>;
    excludeDomains: ReadonlyArray<string>;
}

export interface ResearchSourceMetadata {
    sourceUrl: string;
    title: string;
    publisher: string;
    retrievedAt: Date;
    contentChecksum: string;
}

export interface ResearchCandidate {
    source: ResearchSourceMetadata;
    content: string;
}

export interface ProviderResearchResult {
    candidates: ReadonlyArray<ResearchCandidate>;
}

export type ResearchFailureReason =
    'rate_limited' | 'unavailable' | 'timeout' | 'invalid_response' | 'rejected';

export type ResearchAttemptOutcome = 'success' | 'internal_failure' | ResearchFailureReason;

export interface ResearchAttempt {
    providerId: string;
    provider: string;
    durationMs: number;
    outcome: ResearchAttemptOutcome;
    resultCount?: number;
}

export interface ResearchResult {
    claimId: string;
    providerId: string;
    provider: string;
    candidates: ReadonlyArray<ResearchCandidate>;
    attempts: ReadonlyArray<ResearchAttempt>;
}

export interface ResearchBudget {
    maxAttempts: number;
    attemptTimeoutMs: number;
    totalTimeoutMs: number;
}

export interface ResearchGatewayOptions {
    maxClaimCharacters: number;
    maxContentCharacters: number;
    maxResults: number;
    budget: ResearchBudget;
    retryDelayMs: number;
}
