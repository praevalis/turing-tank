import { z } from 'zod';

import type {
    EvidenceRecord,
    EvidenceService,
} from '@/server/evidence/application/evidence-service';
import type { ResearchResult, ResearchScope } from '@/server/evidence/research/types';
import { TuringError } from '@/server/platform/errors';

import type { InvestorRuntimeContext, InvestorToolRuntime } from '../execution/investor-subgraph';
import { createInvestorTool, type InvestorTool } from '../execution/investor-tool';

const researchClaimToolSchema = z.strictObject({
    claimId: z.string().trim().min(1).max(200),
});

export interface InvestorResearchReference {
    claimId: string;
    referenceId: string;
}

export interface InvestorResearchEvidence {
    evidenceKind: string;
    referenceId: string;
    relationshipKind: string;
    source: {
        publisher: string;
        sourceUrl: string;
        title: string;
    };
    statement: string;
}

export interface InvestorResearchCandidate {
    content: string;
    referenceId: string;
    source: {
        publisher: string;
        sourceUrl: string;
        title: string;
    };
}

export type ResearchClaimToolResult =
    | {
          claimId: string;
          evidence: ReadonlyArray<InvestorResearchEvidence>;
          references: ReadonlyArray<InvestorResearchReference>;
          status: 'reused';
      }
    | {
          candidates: ReadonlyArray<InvestorResearchCandidate>;
          claimId: string;
          references: ReadonlyArray<InvestorResearchReference>;
          status: 'researched';
      }
    | {
          claimId: string;
          code: string;
          message: string;
          references: ReadonlyArray<InvestorResearchReference>;
          retryable: boolean;
          status: 'rejected' | 'unavailable';
      };

export interface ResearchClaimToolDependencies {
    evidenceService: Pick<EvidenceService, 'researchClaim'>;
    researchScope: ResearchScope;
}

/** Exposes one bounded, claim-scoped research operation to an investor subgraph. */
export function createResearchClaimTool(input: ResearchClaimToolDependencies): InvestorTool {
    const description = [
        'Research one founder claim in the active session.',
        'Use this only when the claim is relevant to the investor assessment.',
        'The operation returns accepted evidence or bounded source candidates.',
        'It does not accept evidence, search arbitrary topics, or expose raw provider responses.',
    ].join(' ');

    return createInvestorTool({
        description,
        execute: async ({ claimId }, runtime: InvestorToolRuntime) =>
            JSON.stringify(
                await researchClaim(claimId, runtime.state.context.sessionId, {
                    ...input,
                    userId: runtime.context.userId,
                }),
            ),
        input: {
            jsonSchema: {
                type: 'object',
                properties: {
                    claimId: { type: 'string', minLength: 1, maxLength: 200 },
                },
                required: ['claimId'],
                additionalProperties: false,
            },
            name: 'research_claim_input',
        },
        name: 'research_claim',
        schema: researchClaimToolSchema,
    });
}

/** Executes the bounded claim research operation for one investor run. */
export async function researchClaim(
    claimId: string,
    sessionId: string,
    context: ResearchClaimToolDependencies & Pick<InvestorRuntimeContext, 'userId'>,
): Promise<ResearchClaimToolResult> {
    try {
        const result = await context.evidenceService.researchClaim(
            context.userId,
            sessionId,
            claimId,
            context.researchScope,
        );

        if (result.status === 'reused') {
            return toReusedResult(claimId, result.evidence);
        }

        return toResearchedResult(result.result);
    } catch (error: unknown) {
        if (!(error instanceof TuringError)) {
            throw error;
        }

        return toFailureResult(claimId, error);
    }
}

function toReusedResult(
    claimId: string,
    evidence: ReadonlyArray<EvidenceRecord>,
): ResearchClaimToolResult {
    const records = evidence.map((record) => {
        const referenceId = `accepted:${record.evidenceItem.id}`;
        return {
            evidenceKind: record.evidenceItem.evidenceKind,
            referenceId,
            relationshipKind: record.evidenceClaim.relationshipKind,
            source: {
                publisher: record.source.publisher,
                sourceUrl: record.source.sourceUrl,
                title: record.source.title,
            },
            statement: record.evidenceItem.statement,
        } satisfies InvestorResearchEvidence;
    });

    return {
        claimId,
        evidence: records,
        references: records.map(({ referenceId }) => ({ claimId, referenceId })),
        status: 'reused',
    };
}

function toResearchedResult(result: ResearchResult): ResearchClaimToolResult {
    const candidates = result.candidates.map((candidate, index) => {
        const referenceId = `candidate:${result.claimId}:${index}`;
        return {
            content: candidate.content,
            referenceId,
            source: {
                publisher: candidate.source.publisher,
                sourceUrl: candidate.source.sourceUrl,
                title: candidate.source.title,
            },
        } satisfies InvestorResearchCandidate;
    });

    return {
        candidates,
        claimId: result.claimId,
        references: candidates.map(({ referenceId }) => ({
            claimId: result.claimId,
            referenceId,
        })),
        status: 'researched',
    };
}

function toFailureResult(claimId: string, error: TuringError): ResearchClaimToolResult {
    const retryable = error.kind === 'temporarily_unavailable';
    const status =
        error.kind === 'invalid_input' ||
        error.kind === 'missing_resource' ||
        error.kind === 'state_conflict' ||
        error.kind === 'unauthorized'
            ? 'rejected'
            : 'unavailable';

    return {
        claimId,
        code: error.code,
        message: error.message,
        references: [],
        retryable,
        status,
    };
}
