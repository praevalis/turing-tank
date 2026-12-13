import type { ClaimRepository } from '@/server/pitches/domain/repositories';
import type { SessionRepository } from '@/server/sessions/domain/repositories';

import type {
    EvidenceClaimRepository,
    EvidenceItemRepository,
    SourceRepository,
} from '../domain/repositories';

export interface EvidenceRepositorySet {
    claims: ClaimRepository;
    evidenceClaims: EvidenceClaimRepository;
    evidenceItems: EvidenceItemRepository;
    sessions: SessionRepository;
    sources: SourceRepository;
}

export interface EvidenceUnitOfWork {
    /**
     * Runs evidence persistence inside an authenticated transaction-scoped database context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Evidence repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: EvidenceRepositorySet) => Promise<Result>,
    ): Promise<Result>;
}
