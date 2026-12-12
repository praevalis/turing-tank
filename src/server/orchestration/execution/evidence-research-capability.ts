import type {
    EvidenceRecord,
    EvidenceService,
} from '@/server/evidence/application/evidence-service';
import type { ResearchScope } from '@/server/evidence/research/types';
import type {
    InvestorResearchCapability,
    InvestorResearchEvidenceRecord,
    InvestorResearchLookupResult,
} from '@/server/investors/tools';

export interface EvidenceResearchCapabilityDependencies {
    evidenceService: Pick<EvidenceService, 'researchClaim'>;
    researchScope: ResearchScope;
}

/** Provides the investor research capability through the evidence application. */
export class EvidenceResearchCapability implements InvestorResearchCapability {
    private readonly evidenceService: Pick<EvidenceService, 'researchClaim'>;
    private readonly researchScope: ResearchScope;

    public constructor({ evidenceService, researchScope }: EvidenceResearchCapabilityDependencies) {
        this.evidenceService = evidenceService;
        this.researchScope = researchScope;
    }

    /**
     * Researches one claim and returns only the safe investor-facing projection.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session containing the claim.
     * @param claimId Confirmed claim to research.
     * @returns Accepted evidence or bounded transient research candidates.
     */
    public async researchClaim(
        userId: string,
        sessionId: string,
        claimId: string,
    ): Promise<InvestorResearchLookupResult> {
        const result = await this.evidenceService.researchClaim(
            userId,
            sessionId,
            claimId,
            this.researchScope,
        );

        if (result.status === 'reused') {
            return {
                claimId,
                evidence: result.evidence.map(toInvestorEvidence),
                status: 'reused',
            };
        }

        return {
            candidates: result.result.candidates.map(({ content, source }) => ({
                content,
                source: {
                    publisher: source.publisher,
                    sourceUrl: source.sourceUrl,
                    title: source.title,
                },
            })),
            claimId: result.result.claimId,
            status: 'researched',
        };
    }
}

/**
 * Projects accepted evidence onto the fields shared by investor contexts and research tools.
 * @param record Accepted evidence with its source and claim relationship.
 * @returns Investor-safe evidence details.
 */
export function toInvestorEvidence(record: EvidenceRecord): InvestorResearchEvidenceRecord {
    return {
        evidenceItemId: record.evidenceItem.id,
        evidenceKind: record.evidenceItem.evidenceKind,
        relationshipKind: record.evidenceClaim.relationshipKind,
        source: {
            publisher: record.source.publisher,
            sourceUrl: record.source.sourceUrl,
            title: record.source.title,
        },
        statement: record.evidenceItem.statement,
    };
}
