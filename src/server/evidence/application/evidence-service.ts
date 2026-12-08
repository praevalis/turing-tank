import type { Claim } from '@/server/pitches/domain/entities';

import type { EvidenceClaim, EvidenceItem, Source } from '../domain/entities';
import type { EvidenceKind, EvidenceRelationshipKind } from '../domain/enums';
import {
    EvidenceClaimNotFoundError,
    EvidenceResearchResultInvalidError,
    EvidenceSessionNotFoundError,
} from '../domain/errors';
import type { EvidenceRepositorySet, EvidenceUnitOfWork } from '../domain/repositories';
import { assertClaimCanReceiveEvidence } from '../domain/validation';
import type { ResearchGateway } from '../research/ports/research-gateway';
import type {
    ResearchCandidate,
    ResearchRequest,
    ResearchResult,
    ResearchScope,
} from '../research/types';

export interface EvidenceCandidateAcceptance {
    candidateIndex: number;
    evidenceKind: EvidenceKind;
    relationshipKind: EvidenceRelationshipKind;
}

export interface EvidenceAcceptanceRequest {
    sessionId: string;
    result: ResearchResult;
    acceptedCandidates: ReadonlyArray<EvidenceCandidateAcceptance>;
}

export interface EvidenceRecord {
    evidenceClaim: EvidenceClaim;
    evidenceItem: EvidenceItem;
    source: Source;
}

export type ResearchStatus = 'verified' | 'unverified';

export interface ClaimResearchStatus {
    claimId: string;
    evidenceCount: number;
    status: ResearchStatus;
}

export interface SessionResearchStatus {
    claims: ReadonlyArray<ClaimResearchStatus>;
    sessionId: string;
}

export type ClaimResearchResult =
    | { evidence: ReadonlyArray<EvidenceRecord>; status: 'reused' }
    | { result: ResearchResult; status: 'researched' };

export interface EvidenceAcceptanceResult {
    accepted: ReadonlyArray<EvidenceRecord>;
    status: 'accepted' | 'unverified';
}

/** Coordinates claim research, evidence acceptance, and evidence projections. */
export class EvidenceService {
    public constructor(
        private readonly unitOfWork: EvidenceUnitOfWork,
        private readonly researchGateway: ResearchGateway,
    ) {}

    /**
     * Reuses accepted evidence for a claim or researches it when no evidence exists.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session containing the claim.
     * @param claimId Confirmed claim to research.
     * @param scope Bounded research scope.
     * @returns Existing accepted evidence or transient provider-neutral research candidates.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible or has no pitch.
     * @throws {EvidenceClaimNotFoundError} When the claim is not part of the session pitch.
     * @throws {EvidenceClaimNotConfirmedError} When the claim is not current and confirmed.
     */
    public async researchClaim(
        userId: string,
        sessionId: string,
        claimId: string,
        scope: ResearchScope,
    ): Promise<ClaimResearchResult> {
        const context = await this.unitOfWork.run(
            userId,
            async ({ claims, evidenceClaims, evidenceItems, sessions, sources }) => {
                const claim = await this.findConfirmedClaim(
                    { claims, sessions },
                    sessionId,
                    claimId,
                );
                const evidence = await this.listEvidenceRecords(
                    { evidenceClaims, evidenceItems, sources },
                    sessionId,
                    claim.id,
                );

                return { claim, evidence };
            },
        );

        if (context.evidence.length > 0) {
            return { evidence: context.evidence, status: 'reused' };
        }

        const request: ResearchRequest = {
            claimId: context.claim.id,
            claimText: context.claim.claimText,
            scope,
        };

        return {
            result: await this.researchGateway.research(request),
            status: 'researched',
        };
    }

    /**
     * Lists accepted evidence for a visible session.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @returns Evidence with provenance and claim relationships in deterministic order.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible.
     */
    public getSessionEvidence(
        userId: string,
        sessionId: string,
    ): Promise<ReadonlyArray<EvidenceRecord>> {
        return this.unitOfWork.run(
            userId,
            async ({ evidenceClaims, evidenceItems, sessions, sources }) => {
                const session = await sessions.findById(sessionId);
                if (session === undefined) {
                    throw new EvidenceSessionNotFoundError();
                }

                return this.listEvidenceRecords(
                    { evidenceClaims, evidenceItems, sources },
                    sessionId,
                );
            },
        );
    }

    /**
     * Lists accepted evidence for a current confirmed claim in a visible session.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session containing the claim.
     * @param claimId Current confirmed claim identifier.
     * @returns Evidence with provenance and the claim relationship.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible or has no pitch.
     * @throws {EvidenceClaimNotFoundError} When the claim is not part of the session pitch.
     * @throws {EvidenceClaimNotConfirmedError} When the claim is not current and confirmed.
     */
    public getClaimEvidence(
        userId: string,
        sessionId: string,
        claimId: string,
    ): Promise<ReadonlyArray<EvidenceRecord>> {
        return this.unitOfWork.run(
            userId,
            async ({ claims, evidenceClaims, evidenceItems, sessions, sources }) => {
                const claim = await this.findConfirmedClaim(
                    { claims, sessions },
                    sessionId,
                    claimId,
                );

                return this.listEvidenceRecords(
                    { evidenceClaims, evidenceItems, sources },
                    sessionId,
                    claim.id,
                );
            },
        );
    }

    /**
     * Derives research status from durable accepted evidence for current confirmed claims.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @returns Current claims and whether each has accepted evidence.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible.
     */
    public getResearchStatus(userId: string, sessionId: string): Promise<SessionResearchStatus> {
        return this.unitOfWork.run(
            userId,
            async ({ claims, evidenceClaims, evidenceItems, sessions, sources }) => {
                const session = await sessions.findById(sessionId);
                if (session === undefined) {
                    throw new EvidenceSessionNotFoundError();
                }
                if (session.pitchId === null) {
                    return { claims: [], sessionId };
                }

                const currentClaims = (await claims.listByPitchId(session.pitchId)).filter(
                    (claim) =>
                        claim.confirmationStatus === 'confirmed' &&
                        claim.supersededByClaimId === null,
                );
                const evidence = await this.listEvidenceRecords(
                    { evidenceClaims, evidenceItems, sources },
                    sessionId,
                );
                const evidenceCountByClaim = new Map<string, number>();

                for (const record of evidence) {
                    const claimId = record.evidenceClaim.claimId;
                    evidenceCountByClaim.set(claimId, (evidenceCountByClaim.get(claimId) ?? 0) + 1);
                }

                return {
                    claims: currentClaims.map((claim) => {
                        const evidenceCount = evidenceCountByClaim.get(claim.id) ?? 0;
                        return {
                            claimId: claim.id,
                            evidenceCount,
                            status: evidenceCount > 0 ? 'verified' : 'unverified',
                        };
                    }),
                    sessionId,
                };
            },
        );
    }

    /**
     * Validates selected research candidates and persists them as shared session evidence.
     *
     * @param userId Authenticated user identifier.
     * @param request Research output and the candidates selected for acceptance.
     * @returns Existing or newly accepted evidence, or an unverified result when nothing was selected.
     * @throws {EvidenceResearchResultInvalidError} When selected research cannot be validated.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible or has no pitch.
     * @throws {EvidenceClaimNotFoundError} When the claim is not part of the session pitch.
     * @throws {EvidenceClaimNotConfirmedError} When the claim is not current and confirmed.
     */
    public async acceptResearch(
        userId: string,
        request: EvidenceAcceptanceRequest,
    ): Promise<EvidenceAcceptanceResult> {
        const claimId = request.result.claimId;

        return this.unitOfWork.run(
            userId,
            async ({ claims, evidenceClaims, evidenceItems, sessions, sources }) => {
                await this.findConfirmedClaim(
                    { claims, sessions },
                    request.sessionId,
                    claimId,
                    true,
                );

                const existingEvidence = await this.listEvidenceRecords(
                    { evidenceClaims, evidenceItems, sources },
                    request.sessionId,
                    claimId,
                );
                if (existingEvidence.length > 0) {
                    return { accepted: existingEvidence, status: 'accepted' };
                }

                const acceptedCandidates = validateAcceptedCandidates(request);
                if (acceptedCandidates.length === 0) {
                    return { accepted: [], status: 'unverified' };
                }

                const accepted: EvidenceRecord[] = [];
                for (const acceptedCandidate of acceptedCandidates) {
                    const source = await sources.create(
                        acceptedCandidate.candidate.source.sourceUrl,
                        acceptedCandidate.candidate.source.title,
                        acceptedCandidate.candidate.source.publisher,
                        acceptedCandidate.candidate.source.retrievedAt,
                        acceptedCandidate.candidate.source.contentChecksum,
                    );
                    const evidenceItem = await evidenceItems.create(
                        request.sessionId,
                        source.id,
                        acceptedCandidate.candidate.content,
                        acceptedCandidate.evidenceKind,
                    );
                    const evidenceClaim = await evidenceClaims.create(
                        evidenceItem.id,
                        claimId,
                        acceptedCandidate.relationshipKind,
                    );

                    accepted.push({ evidenceClaim, evidenceItem, source });
                }

                return { accepted, status: 'accepted' };
            },
        );
    }

    /**
     * Composes entity rows into the application projection consumed by evidence workflows.
     *
     * @param repositories Entity repositories used to load the projection.
     * @param sessionId Session identifier.
     * @param claimId Optional claim filter.
     * @returns Accepted evidence records in relationship creation order.
     */
    private async listEvidenceRecords(
        {
            evidenceClaims,
            evidenceItems,
            sources,
        }: Pick<EvidenceRepositorySet, 'evidenceClaims' | 'evidenceItems' | 'sources'>,
        sessionId: string,
        claimId?: string,
    ): Promise<ReadonlyArray<EvidenceRecord>> {
        const items = await evidenceItems.listBySessionId(sessionId);
        if (items.length === 0) {
            return [];
        }

        const relationships = await evidenceClaims.listByEvidenceItemIds(
            items.map((item) => item.id),
        );
        const filteredRelationships =
            claimId === undefined
                ? relationships
                : relationships.filter((relationship) => relationship.claimId === claimId);
        if (filteredRelationships.length === 0) {
            return [];
        }

        const sourcesById = new Map(
            (await sources.listByIds([...new Set(items.map((item) => item.sourceId))])).map(
                (source) => [source.id, source],
            ),
        );
        const itemsById = new Map(items.map((item) => [item.id, item]));

        return filteredRelationships.map((evidenceClaim) => {
            const evidenceItem = itemsById.get(evidenceClaim.evidenceItemId);
            const source =
                evidenceItem === undefined ? undefined : sourcesById.get(evidenceItem.sourceId);
            if (evidenceItem === undefined || source === undefined) {
                throw new Error('Accepted evidence has incomplete provenance.');
            }

            return { evidenceClaim, evidenceItem, source };
        });
    }

    /** Resolves the claim context needed by research, reads, and acceptance. */
    private async findConfirmedClaim(
        { claims, sessions }: Pick<EvidenceRepositorySet, 'claims' | 'sessions'>,
        sessionId: string,
        claimId: string,
        lockSession = false,
    ): Promise<Claim> {
        const session = await (lockSession
            ? sessions.findByIdForUpdate(sessionId)
            : sessions.findById(sessionId));
        if (session === undefined || session.pitchId === null) {
            throw new EvidenceSessionNotFoundError();
        }

        const claim = (await claims.listByPitchId(session.pitchId)).find(
            (candidate) => candidate.id === claimId,
        );
        if (claim === undefined) {
            throw new EvidenceClaimNotFoundError();
        }
        assertClaimCanReceiveEvidence(claim);

        return claim;
    }
}

interface ValidatedEvidenceCandidate {
    candidate: ResearchCandidate;
    evidenceKind: EvidenceKind;
    relationshipKind: EvidenceRelationshipKind;
}

function validateAcceptedCandidates(
    request: EvidenceAcceptanceRequest,
): ReadonlyArray<ValidatedEvidenceCandidate> {
    const accepted: ValidatedEvidenceCandidate[] = [];
    const acceptedIndices = new Set<number>();

    for (const candidateAcceptance of request.acceptedCandidates) {
        if (
            !Number.isInteger(candidateAcceptance.candidateIndex) ||
            candidateAcceptance.candidateIndex < 0 ||
            candidateAcceptance.candidateIndex >= request.result.candidates.length
        ) {
            throw new EvidenceResearchResultInvalidError();
        }

        if (acceptedIndices.has(candidateAcceptance.candidateIndex)) {
            throw new EvidenceResearchResultInvalidError();
        }

        const candidate = request.result.candidates[candidateAcceptance.candidateIndex];
        if (candidate === undefined) {
            throw new EvidenceResearchResultInvalidError();
        }

        acceptedIndices.add(candidateAcceptance.candidateIndex);
        accepted.push({
            candidate,
            evidenceKind: candidateAcceptance.evidenceKind,
            relationshipKind: candidateAcceptance.relationshipKind,
        });
    }

    return accepted;
}
