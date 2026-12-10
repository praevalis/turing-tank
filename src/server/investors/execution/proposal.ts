import { z } from 'zod';

import { InvestorProposalInvalidError } from './errors';

const investorActionSchema = z.discriminatedUnion('type', [
    z.strictObject({
        question: z.string().trim().min(1).max(2_000),
        type: z.literal('ask_founder'),
    }),
    z.strictObject({
        claimId: z.string().trim().min(1).max(200),
        type: z.literal('research_claim'),
    }),
    z.strictObject({
        type: z.literal('continue_analysis'),
    }),
    z.strictObject({
        type: z.literal('complete'),
    }),
]);

const investorEvidenceReferenceSchema = z.strictObject({
    evidenceItemId: z.string().trim().min(1).max(200),
});

const investorProposalSchema = z.strictObject({
    rationale: z.string().trim().min(1).max(4_000),
    requestedAction: investorActionSchema,
    summary: z.string().trim().min(1).max(2_000),
    supportingEvidence: z.array(investorEvidenceReferenceSchema).max(20),
});

export type InvestorAction = z.output<typeof investorActionSchema>;
export type InvestorEvidenceReference = z.output<typeof investorEvidenceReferenceSchema>;
export type InvestorProposal = z.output<typeof investorProposalSchema>;

/** Parses the model proposal at the model-to-application boundary. */
export function parseInvestorProposal(value: unknown): InvestorProposal {
    try {
        return investorProposalSchema.parse(value);
    } catch {
        throw new InvestorProposalInvalidError();
    }
}

export const investorProposalOutput = {
    name: 'investor_proposal',
    jsonSchema: {
        type: 'object',
        properties: {
            rationale: { type: 'string', minLength: 1, maxLength: 4_000 },
            requestedAction: {
                oneOf: [
                    {
                        type: 'object',
                        properties: {
                            question: { type: 'string', minLength: 1, maxLength: 2_000 },
                            type: { const: 'ask_founder' },
                        },
                        required: ['question', 'type'],
                        additionalProperties: false,
                    },
                    {
                        type: 'object',
                        properties: {
                            claimId: { type: 'string', minLength: 1, maxLength: 200 },
                            type: { const: 'research_claim' },
                        },
                        required: ['claimId', 'type'],
                        additionalProperties: false,
                    },
                    {
                        type: 'object',
                        properties: { type: { const: 'continue_analysis' } },
                        required: ['type'],
                        additionalProperties: false,
                    },
                    {
                        type: 'object',
                        properties: { type: { const: 'complete' } },
                        required: ['type'],
                        additionalProperties: false,
                    },
                ],
            },
            summary: { type: 'string', minLength: 1, maxLength: 2_000 },
            supportingEvidence: {
                type: 'array',
                maxItems: 20,
                items: {
                    type: 'object',
                    properties: {
                        evidenceItemId: { type: 'string', minLength: 1, maxLength: 200 },
                    },
                    required: ['evidenceItemId'],
                    additionalProperties: false,
                },
            },
        },
        required: ['rationale', 'requestedAction', 'summary', 'supportingEvidence'],
        additionalProperties: false,
    } as const,
    parse: parseInvestorProposal,
};
