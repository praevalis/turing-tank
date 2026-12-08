import type { ClaimRepository } from '@/server/pitches/domain/repositories';
import type { Session } from '@/server/sessions/domain/entities';

import type { EvidenceClaim, EvidenceItem, Source } from './entities';
import type { EvidenceKind, EvidenceRelationshipKind } from './enums';

export interface SourceRepository {
    /**
     * Persists provenance metadata for an external reference.
     *
     * @param sourceUrl Source URL.
     * @param title Source title.
     * @param publisher Source publisher.
     * @param retrievedAt Retrieval timestamp.
     * @param contentChecksum Checksum of the retrieved source content.
     * @returns The persisted source.
     */
    create(
        sourceUrl: string,
        title: string,
        publisher: string,
        retrievedAt: Date,
        contentChecksum: string,
    ): Promise<Source>;

    /**
     * Lists provenance metadata for the supplied source identifiers.
     *
     * @param sourceIds Source identifiers.
     * @returns Sources ordered by identifier.
     */
    listByIds(sourceIds: ReadonlyArray<string>): Promise<ReadonlyArray<Source>>;
}

export interface EvidenceItemRepository {
    /**
     * Persists one evidence item for a visible session.
     *
     * @param sessionId Session identifier.
     * @param sourceId Source identifier.
     * @param statement Accepted evidence statement.
     * @param evidenceKind Evidence classification.
     * @returns The persisted evidence item.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible to the user.
     */
    create(
        sessionId: string,
        sourceId: string,
        statement: string,
        evidenceKind: EvidenceKind,
    ): Promise<EvidenceItem>;

    /**
     * Lists evidence items belonging to a visible session in creation order.
     *
     * @param sessionId Session identifier.
     * @param evidenceKind Optional evidence-kind filter.
     * @returns Evidence items without source or claim composition.
     */
    listBySessionId(
        sessionId: string,
        evidenceKind?: EvidenceKind,
    ): Promise<ReadonlyArray<EvidenceItem>>;
}

export interface EvidenceClaimRepository {
    /**
     * Persists one claim relationship for one evidence item.
     *
     * @param evidenceItemId Evidence item identifier.
     * @param claimId Claim identifier.
     * @param relationshipKind Relationship between the evidence and claim.
     * @returns The persisted claim relationship.
     */
    create(
        evidenceItemId: string,
        claimId: string,
        relationshipKind: EvidenceRelationshipKind,
    ): Promise<EvidenceClaim>;

    /**
     * Persists multiple claim relationships for one evidence item.
     *
     * @param evidenceItemId Evidence item identifier.
     * @param relationships Claim relationships to persist.
     * @returns The persisted claim relationships.
     * @throws {EvidenceClaimRelationshipConflictError} When a claim is repeated in the input.
     */
    createMany(
        evidenceItemId: string,
        relationships: ReadonlyArray<{
            claimId: string;
            relationshipKind: EvidenceRelationshipKind;
        }>,
    ): Promise<ReadonlyArray<EvidenceClaim>>;

    /**
     * Lists relationships belonging to one evidence item.
     *
     * @param evidenceItemId Evidence item identifier.
     * @param relationshipKind Optional relationship filter.
     * @returns Claim relationships ordered by creation time.
     */
    listByEvidenceItemId(
        evidenceItemId: string,
        relationshipKind?: EvidenceRelationshipKind,
    ): Promise<ReadonlyArray<EvidenceClaim>>;

    /**
     * Lists relationships belonging to one claim.
     *
     * @param claimId Claim identifier.
     * @param relationshipKind Optional relationship filter.
     * @returns Claim relationships ordered by creation time.
     */
    listByClaimId(
        claimId: string,
        relationshipKind?: EvidenceRelationshipKind,
    ): Promise<ReadonlyArray<EvidenceClaim>>;

    /**
     * Lists relationships for multiple evidence items.
     *
     * @param evidenceItemIds Evidence item identifiers.
     * @returns Relationships ordered by creation time and identifier.
     */
    listByEvidenceItemIds(
        evidenceItemIds: ReadonlyArray<string>,
    ): Promise<ReadonlyArray<EvidenceClaim>>;
}

export interface EvidenceSessionRepository {
    /**
     * Finds a session visible to the authenticated user.
     *
     * @param sessionId Session identifier.
     * @returns The visible session, or undefined when it is inaccessible.
     */
    findById(sessionId: string): Promise<Session | undefined>;

    /**
     * Locks a visible session for a short evidence acceptance transaction.
     *
     * @param sessionId Session identifier.
     * @returns The visible session, or undefined when it is inaccessible.
     */
    findByIdForUpdate(sessionId: string): Promise<Session | undefined>;
}

export interface EvidenceRepositorySet {
    claims: Pick<ClaimRepository, 'listByPitchId'>;
    evidenceClaims: EvidenceClaimRepository;
    evidenceItems: EvidenceItemRepository;
    sessions: EvidenceSessionRepository;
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
