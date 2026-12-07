import type { ResearchRequest, ResearchResult } from '../types';

/** Application-owned claim research, independent of a lookup provider. */
export interface ResearchGateway {
    /**
     * Researches one confirmed claim within the supplied scope and execution policy.
     *
     * @param request Confirmed claim and bounded lookup scope.
     * @returns Transient source-backed candidates and safe attempt metadata.
     */
    research(request: ResearchRequest): Promise<ResearchResult>;
}
