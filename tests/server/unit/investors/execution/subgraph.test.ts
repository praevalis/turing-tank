import { describe, expect, it } from 'vitest';

import {
    InvestorSubgraph,
    InvestorKeyMismatchError,
    InvestorProposalInvalidError,
} from '@/server/investors/execution';
import { createResearchClaimTool } from '@/server/investors/tools';
import {
    createInvestor,
    createInvestorContext,
    createInvestorProposal,
    createModelGateway,
    createResearchCapability,
} from '@tests/fixtures/investors';

function createRuntimeContext() {
    return { userId: 'user-id' };
}

function createGraph(
    investor = createInvestor(),
    modelGateway = createModelGateway(),
    research = createResearchCapability({
        candidates: [
            {
                content: 'The source reports a relevant market measurement.',
                source: {
                    publisher: 'Example Publisher',
                    sourceUrl: 'https://example.com/candidate',
                    title: 'Candidate Source',
                },
            },
        ],
        claimId: 'claim-id',
        status: 'researched',
    }),
) {
    return new InvestorSubgraph({
        investor,
        modelGateway,
        tools: [
            createResearchClaimTool({
                research,
            }),
        ],
    });
}

describe('investor subgraph', () => {
    it('rejects an investor that does not match the pinned investor key', async () => {
        const context = createInvestorContext();
        const graph = createGraph(
            createInvestor({ key: 'product_technology' }),
            createModelGateway(),
        );

        await expect(graph.run(context, createRuntimeContext())).rejects.toEqual(
            expect.objectContaining({
                code: 'investor_key_mismatch',
            } satisfies Partial<InvestorKeyMismatchError>),
        );
    });

    it('executes a bounded research tool call before returning an explicit proposal', async () => {
        const context = createInvestorContext();
        const research = createResearchCapability({
            candidates: [],
            claimId: 'claim-id',
            status: 'researched',
        });
        const modelGateway = createModelGateway();
        modelGateway.invokeToolStepMock
            .mockResolvedValueOnce({
                attempts: [],
                clientId: 'client-id',
                model: 'example-model',
                provider: 'example',
                toolCalls: [
                    {
                        arguments: { claimId: 'claim-id' },
                        id: 'tool-call-id',
                        name: 'research_claim',
                    },
                ],
                usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
                value: undefined,
            })
            .mockResolvedValueOnce({
                attempts: [],
                clientId: 'client-id',
                model: 'example-model',
                provider: 'example',
                toolCalls: [],
                usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
                value: createInvestorProposal({
                    assessment: {
                        confidence: 0.8,
                        currentPosition: 'interested' as const,
                        rationale: 'The source-backed result supports the assessment.',
                        summary: 'The market claim has relevant supporting evidence.',
                        supportingEvidence: [],
                    },
                }),
            });

        const graph = createGraph(createInvestor(), modelGateway, research);
        const result = await graph.run(context, createRuntimeContext());

        expect(result).toEqual(
            createInvestorProposal({
                assessment: {
                    confidence: 0.8,
                    currentPosition: 'interested',
                    rationale: 'The source-backed result supports the assessment.',
                    summary: 'The market claim has relevant supporting evidence.',
                    supportingEvidence: [],
                },
            }),
        );
        expect(research.researchClaim).toHaveBeenCalledTimes(1);
        expect(modelGateway.invokeToolStepMock).toHaveBeenCalledTimes(2);
    });

    it('rejects a proposal that cites evidence outside the execution context', async () => {
        const modelGateway = createModelGateway();
        modelGateway.invokeToolStepMock.mockResolvedValue({
            attempts: [],
            clientId: 'client-id',
            model: 'example-model',
            provider: 'example',
            toolCalls: [],
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            value: createInvestorProposal({
                assessment: {
                    confidence: 0.4,
                    currentPosition: 'pass' as const,
                    rationale: 'This reference was not available to the investor.',
                    summary: 'Invalid evidence reference.',
                    supportingEvidence: [{ evidenceItemId: 'fabricated-reference' }],
                },
            }),
        });
        const graph = createGraph(createInvestor(), modelGateway);

        await expect(graph.run(createInvestorContext(), createRuntimeContext())).rejects.toEqual(
            expect.objectContaining({
                code: 'investor_proposal_invalid',
            } satisfies Partial<InvestorProposalInvalidError>),
        );
    });

    it('stops when the model would exceed the configured step budget', async () => {
        const research = createResearchCapability({
            candidates: [],
            claimId: 'claim-id',
            status: 'researched',
        });
        const modelGateway = createModelGateway();
        modelGateway.invokeToolStepMock.mockResolvedValue({
            attempts: [],
            clientId: 'client-id',
            model: 'example-model',
            provider: 'example',
            toolCalls: [
                {
                    arguments: { claimId: 'claim-id' },
                    id: 'tool-call-id',
                    name: 'research_claim',
                },
            ],
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            value: undefined,
        });
        const graph = new InvestorSubgraph({
            investor: createInvestor(),
            modelGateway,
            options: { maxModelSteps: 1 },
            tools: [
                createResearchClaimTool({
                    research,
                }),
            ],
        });

        await expect(graph.run(createInvestorContext(), createRuntimeContext())).rejects.toEqual(
            expect.objectContaining({ code: 'investor_model_steps_limit_exceeded' }),
        );
        expect(research.researchClaim).toHaveBeenCalledTimes(1);
    });
});
