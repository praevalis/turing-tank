import { z } from 'zod';

import { TuringError } from '@/server/platform/errors';
import type { GraphRuntimeContext } from '@/server/platform/graph-context';

import type { InvestorEvidenceDetails, InvestorEvidenceSource } from '../execution/context';
import type { InvestorToolRuntime } from '../execution/investor-subgraph';
import { createInvestorTool, type InvestorTool } from '../execution/investor-tool';

const researchClaimToolSchema = z.strictObject({
    claimId: z.string().trim().min(1).max(200),
});

export interface InvestorResearchReference {
    claimId: string;
    referenceId: string;
}

export interface InvestorResearchEvidenceRecord extends InvestorEvidenceDetails {
    evidenceItemId: string;
}

export interface InvestorResearchEvidence extends InvestorEvidenceDetails {
    referenceId: string;
}

export interface InvestorResearchCandidateRecord {
    content: string;
    source: InvestorEvidenceSource;
}

export interface InvestorResearchCandidate extends InvestorResearchCandidateRecord {
    referenceId: string;
}

export type InvestorResearchLookupResult =
    | {
          claimId: string;
          evidence: ReadonlyArray<InvestorResearchEvidenceRecord>;
          status: 'reused';
      }
    | {
          candidates: ReadonlyArray<InvestorResearchCandidateRecord>;
          claimId: string;
          status: 'researched';
      };

export interface InvestorResearchCapability {
    /** Performs one bounded claim lookup for an investor tool. */
    researchClaim(
        userId: string,
        sessionId: string,
        claimId: string,
    ): Promise<InvestorResearchLookupResult>;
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
    research: InvestorResearchCapability;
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
                    research: input.research,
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
    context: ResearchClaimToolDependencies & GraphRuntimeContext,
): Promise<ResearchClaimToolResult> {
    try {
        const result = await context.research.researchClaim(context.userId, sessionId, claimId);

        if (result.status === 'reused') {
            return toReusedResult(claimId, result.evidence);
        }

        return toResearchedResult(result.claimId, result.candidates);
    } catch (error: unknown) {
        if (!(error instanceof TuringError)) {
            throw error;
        }

        return toFailureResult(claimId, error);
    }
}

function toReusedResult(
    claimId: string,
    evidence: ReadonlyArray<InvestorResearchEvidenceRecord>,
): ResearchClaimToolResult {
    const records = evidence.map((record) => {
        const referenceId = `accepted:${record.evidenceItemId}`;
        return {
            evidenceKind: record.evidenceKind,
            referenceId,
            relationshipKind: record.relationshipKind,
            source: record.source,
            statement: record.statement,
        } satisfies InvestorResearchEvidence;
    });

    return {
        claimId,
        evidence: records,
        references: records.map(({ referenceId }) => ({ claimId, referenceId })),
        status: 'reused',
    };
}

function toResearchedResult(
    claimId: string,
    records: ReadonlyArray<InvestorResearchCandidateRecord>,
): ResearchClaimToolResult {
    const candidates = records.map((candidate, index) => {
        const referenceId = `candidate:${claimId}:${index}`;
        return {
            content: candidate.content,
            referenceId,
            source: candidate.source,
        } satisfies InvestorResearchCandidate;
    });

    return {
        candidates,
        claimId,
        references: candidates.map(({ referenceId }) => ({
            claimId,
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
