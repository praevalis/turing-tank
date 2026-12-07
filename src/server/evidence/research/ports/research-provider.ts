import type { ProviderResearchRequest, ProviderResearchResult } from '../types';

/** Performs one provider request without retries or application policy. */
export interface ResearchProvider {
    readonly id: string;
    readonly provider: string;

    /**
     * Looks up one bounded query and translates the provider response into neutral candidates.
     *
     * @param request Provider-neutral lookup parameters.
     * @param signal Cancellation covering the request and response-body consumption.
     * @returns Validated source-backed candidates that remain transient until accepted.
     */
    lookup(request: ProviderResearchRequest, signal: AbortSignal): Promise<ProviderResearchResult>;
}
