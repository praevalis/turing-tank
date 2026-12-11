import { z } from 'zod';

import { investorPositions } from '@/server/investors/domain/enums';

import { InvestorProposalInvalidError } from './errors';

const investorPositionSchema = z.enum(investorPositions);

const investorEvidenceReferenceSchema = z.strictObject({
    evidenceItemId: z.string().trim().min(1).max(200),
});

const investorAssessmentSchema = z.strictObject({
    confidence: z.number().min(0).max(1),
    currentPosition: investorPositionSchema,
    rationale: z.string().trim().min(1).max(4_000),
    summary: z.string().trim().min(1).max(2_000),
    supportingEvidence: z.array(investorEvidenceReferenceSchema).max(20),
});

const investorAnchorChallengeSchema = z.strictObject({
    challenge: z.string().trim().min(1).max(2_000),
    rationale: z.string().trim().min(1).max(4_000),
    targetInvestorKey: z.string().trim().min(1).max(200).optional(),
});

const investorFollowUpSchema = z.discriminatedUnion('type', [
    z.strictObject({
        question: z.string().trim().min(1).max(2_000),
        type: z.literal('ask_founder'),
    }),
    z.strictObject({
        action: z.enum(['clarify_assumption', 'provide_evidence', 'provide_metric']),
        instruction: z.string().trim().min(1).max(2_000),
        type: z.literal('request_founder_action'),
    }),
]);

const investorInteractionSchema = z.strictObject({
    anchorChallenge: investorAnchorChallengeSchema.nullable(),
    followUp: investorFollowUpSchema.nullable(),
});

const investorResearchRequestSchema = z.strictObject({
    claimId: z.string().trim().min(1).max(200),
    rationale: z.string().trim().min(1).max(2_000),
});

const investorProposalSchema = z.strictObject({
    assessment: investorAssessmentSchema,
    interaction: investorInteractionSchema,
    researchRequests: z.array(investorResearchRequestSchema).max(3),
});

export type InvestorEvidenceReference = z.output<typeof investorEvidenceReferenceSchema>;
export type InvestorAssessment = z.output<typeof investorAssessmentSchema>;
export type InvestorAnchorChallenge = z.output<typeof investorAnchorChallengeSchema>;
export type InvestorFollowUp = z.output<typeof investorFollowUpSchema>;
export type InvestorInteraction = z.output<typeof investorInteractionSchema>;
export type InvestorResearchRequest = z.output<typeof investorResearchRequestSchema>;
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
            assessment: {
                type: 'object',
                properties: {
                    confidence: { type: 'number', minimum: 0, maximum: 1 },
                    currentPosition: { enum: [...investorPositions] },
                    rationale: { type: 'string', minLength: 1, maxLength: 4_000 },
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
                required: [
                    'confidence',
                    'currentPosition',
                    'rationale',
                    'summary',
                    'supportingEvidence',
                ],
                additionalProperties: false,
            },
            interaction: {
                type: 'object',
                properties: {
                    anchorChallenge: {
                        oneOf: [
                            {
                                type: 'object',
                                properties: {
                                    challenge: { type: 'string', minLength: 1, maxLength: 2_000 },
                                    rationale: { type: 'string', minLength: 1, maxLength: 4_000 },
                                    targetInvestorKey: {
                                        type: 'string',
                                        minLength: 1,
                                        maxLength: 200,
                                    },
                                },
                                required: ['challenge', 'rationale'],
                                additionalProperties: false,
                            },
                            { type: 'null' },
                        ],
                    },
                    followUp: {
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
                                    action: {
                                        enum: [
                                            'clarify_assumption',
                                            'provide_evidence',
                                            'provide_metric',
                                        ],
                                    },
                                    instruction: {
                                        type: 'string',
                                        minLength: 1,
                                        maxLength: 2_000,
                                    },
                                    type: { const: 'request_founder_action' },
                                },
                                required: ['action', 'instruction', 'type'],
                                additionalProperties: false,
                            },
                            { type: 'null' },
                        ],
                    },
                },
                required: ['anchorChallenge', 'followUp'],
                additionalProperties: false,
            },
            researchRequests: {
                type: 'array',
                maxItems: 3,
                items: {
                    type: 'object',
                    properties: {
                        claimId: { type: 'string', minLength: 1, maxLength: 200 },
                        rationale: { type: 'string', minLength: 1, maxLength: 2_000 },
                    },
                    required: ['claimId', 'rationale'],
                    additionalProperties: false,
                },
            },
        },
        required: ['assessment', 'interaction', 'researchRequests'],
        additionalProperties: false,
    } as const,
    parse: parseInvestorProposal,
};
