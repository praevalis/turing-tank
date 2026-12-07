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

export interface AcceptedEvidence {
    evidenceClaim: EvidenceClaim;
    evidenceItem: EvidenceItem;
    source: Source;
}

export interface EvidenceAcceptanceResult {
    accepted: ReadonlyArray<AcceptedEvidence>;
    status: 'accepted' | 'unverified';
}

/** Coordinates claim research and the durable acceptance of shared evidence. */
export class EvidenceService {
    public constructor(
        private readonly unitOfWork: EvidenceUnitOfWork,
        private readonly researchGateway: ResearchGateway,
    ) {}

    /**
     * Researches a current confirmed claim without persisting provider candidates.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session containing the claim.
     * @param claimId Confirmed claim to research.
     * @param scope Bounded research scope.
     * @returns Transient provider-neutral research candidates.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible or has no pitch.
     * @throws {EvidenceClaimNotFoundError} When the claim is not part of the session pitch.
     * @throws {EvidenceClaimNotConfirmedError} When the claim is not current and confirmed.
     */
    public async researchClaim(
        userId: string,
        sessionId: string,
        claimId: string,
        scope: ResearchScope,
    ): Promise<ResearchResult> {
        const claim = await this.unitOfWork.run(userId, ({ claims, sessions }) =>
            this.findConfirmedClaim({ claims, sessions }, sessionId, claimId),
        );

        const request: ResearchRequest = {
            claimId: claim.id,
            claimText: claim.claimText,
            scope,
        };

        return this.researchGateway.research(request);
    }

    /**
     * Validates selected research candidates and persists them as shared session evidence.
     *
     * @param userId Authenticated user identifier.
     * @param request Research output and the candidates selected for acceptance.
     * @returns Accepted evidence records, or an unverified result when nothing was selected.
     * @throws {EvidenceResearchResultInvalidError} When selected research cannot be validated.
     * @throws {EvidenceSessionNotFoundError} When the session is not visible or has no pitch.
     * @throws {EvidenceClaimNotFoundError} When the claim is not part of the session pitch.
     * @throws {EvidenceClaimNotConfirmedError} When the claim is not current and confirmed.
     */
    public async acceptResearch(
        userId: string,
        request: EvidenceAcceptanceRequest,
    ): Promise<EvidenceAcceptanceResult> {
        const acceptedCandidates = validateAcceptedCandidates(request);
        const claimId = request.result.claimId;

        return this.unitOfWork.run(
            userId,
            async ({ claims, sessions, sources, evidenceItems, evidenceClaims }) => {
                await this.findConfirmedClaim({ claims, sessions }, request.sessionId, claimId);

                if (acceptedCandidates.length === 0) {
                    return { accepted: [], status: 'unverified' };
                }

                const accepted: AcceptedEvidence[] = [];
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

    /** Resolves the claim context needed by both research and acceptance. */
    private async findConfirmedClaim(
        { claims, sessions }: Pick<EvidenceRepositorySet, 'claims' | 'sessions'>,
        sessionId: string,
        claimId: string,
    ): Promise<Claim> {
        const session = await sessions.findById(sessionId);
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
