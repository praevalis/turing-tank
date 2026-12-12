import type {
    EvidenceCandidateAcceptance,
    EvidenceService,
} from '@/server/evidence/application/evidence-service';
import { ResearchUnavailableError } from '@/server/evidence/research/errors';
import type { ResearchResult, ResearchScope } from '@/server/evidence/research/types';
import type { InvestorEvidenceContext } from '@/server/investors/execution';

import { toInvestorEvidence } from '../execution/evidence-research-capability';
import type { SessionOrchestrationSnapshot } from '../execution/types';

export interface PanelPreparationDependencies {
    evidenceService: Pick<
        EvidenceService,
        'acceptResearch' | 'getSessionEvidence' | 'researchClaim'
    >;
    researchScope: ResearchScope;
    /** Application-owned selection and classification of source-backed candidates. */
    selectCandidates(
        result: ResearchResult,
    ):
        | Promise<ReadonlyArray<EvidenceCandidateAcceptance>>
        | ReadonlyArray<EvidenceCandidateAcceptance>;
}

/** Prepares shared inputs before investigation or a questioning round. */
export class PanelPreparation {
    public constructor(private readonly dependencies: PanelPreparationDependencies) {}

    /**
     * Accepts selected research and fetches the current shared factual record.
     * @param userId Authenticated user who owns the session.
     * @param snapshot Session and current claims used to scope preparation.
     * @param claimIds Claims the panel requested during investigation or the preceding round.
     * @returns Shared inputs for the panel's next work.
     */
    public async prepare(
        userId: string,
        { sessionId, claims }: Pick<SessionOrchestrationSnapshot, 'sessionId' | 'claims'>,
        claimIds: ReadonlyArray<string> = [],
    ): Promise<{ evidence: ReadonlyArray<InvestorEvidenceContext> }> {
        const currentClaimIds = new Set(claims.map(({ id }) => id));
        for (const claimId of new Set(claimIds)) {
            if (currentClaimIds.has(claimId)) {
                await this.acceptClaimResearch(userId, sessionId, claimId);
            }
        }

        const records = await this.dependencies.evidenceService.getSessionEvidence(
            userId,
            sessionId,
        );
        const evidence = records
            .filter(
                ({ evidenceClaim, evidenceItem }) =>
                    evidenceItem.sessionId === sessionId &&
                    currentClaimIds.has(evidenceClaim.claimId),
            )
            .map((record) => ({
                ...toInvestorEvidence(record),
                claimId: record.evidenceClaim.claimId,
                sessionId: record.evidenceItem.sessionId,
            }));
        return { evidence };
    }

    private async acceptClaimResearch(
        userId: string,
        sessionId: string,
        claimId: string,
    ): Promise<void> {
        const { evidenceService, researchScope, selectCandidates } = this.dependencies;
        const research = await evidenceService
            .researchClaim(userId, sessionId, claimId, researchScope)
            .catch((error: unknown) => {
                if (error instanceof ResearchUnavailableError) {
                    // The claim remains unverified when research providers are unavailable.
                    return null;
                }
                throw error;
            });
        if (research?.status !== 'researched') {
            return;
        }

        const acceptedCandidates = await selectCandidates(research.result);
        if (acceptedCandidates.length > 0) {
            await evidenceService.acceptResearch(userId, {
                sessionId,
                result: research.result,
                acceptedCandidates,
            });
        }
    }
}
