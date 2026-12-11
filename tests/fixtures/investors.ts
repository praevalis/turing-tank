import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { vi } from 'vitest';

import type {
    ClaimResearchResult,
    EvidenceRecord,
    EvidenceService,
} from '@/server/evidence/application/evidence-service';
import type { ResearchScope } from '@/server/evidence/research/types';
import type {
    Investor,
    InvestorExecutionContext,
    InvestorProposal,
} from '@/server/investors/execution';
import type {
    InvestorResearchCapability,
    InvestorResearchLookupResult,
} from '@/server/investors/tools';
import type {
    ModelGateway,
    ModelResult,
    ModelToolResult,
    StructuredToolCallingModelRequest,
} from '@/server/platform/llm';

export const investorResearchScope: ResearchScope = {
    excludeDomains: [],
    includeDomains: ['example.com'],
    maxContentCharacters: 1_000,
    maxResults: 3,
};

export function createInvestorContext(
    overrides: Partial<InvestorExecutionContext> = {},
): InvestorExecutionContext {
    return {
        claims: [
            {
                claimKind: 'market',
                claimText: 'The company serves a large market.',
                id: 'claim-id',
            },
        ],
        conversation: [],
        currentAssessment: {
            confidence: null,
            currentPosition: null,
        },
        evidence: [],
        investorDefinitionId: 'investor-definition-id',
        investorKey: 'market-and-growth',
        investorRevision: 1,
        panel: [
            {
                investorDefinitionId: 'investor-definition-id',
                investorKey: 'market-and-growth',
                investorRevision: 1,
            },
            {
                investorDefinitionId: 'product-investor-definition-id',
                investorKey: 'product-technology-and-defensibility',
                investorRevision: 1,
            },
            {
                investorDefinitionId: 'capital-investor-definition-id',
                investorKey: 'capital-and-execution',
                investorRevision: 1,
            },
        ],
        phase: 'investigation',
        pitch: {
            fundraisingAmount: '100000',
            fundraisingCurrency: 'USD',
            fundraisingUse: 'Hiring and distribution.',
            textInput: 'A short founder pitch.',
            valuationTerms: null,
        },
        sessionId: 'session-id',
        sessionRevision: '0',
        ...overrides,
    };
}

export function createInvestor(overrides: Partial<Investor> = {}): Investor {
    return {
        buildMessages: () => [
            new SystemMessage('You are a fair and skeptical investor.'),
            new HumanMessage('Assess the supplied founder context.'),
        ],
        key: 'market-and-growth',
        tools: [],
        ...overrides,
    };
}

export function createInvestorProposal(
    overrides: Partial<InvestorProposal> = {},
): InvestorProposal {
    return {
        assessment: {
            confidence: 0.6,
            currentPosition: 'interested',
            rationale: 'The supplied context supports further assessment.',
            summary: 'The supplied context is available for assessment.',
            supportingEvidence: [],
        },
        interaction: {
            anchorChallenge: null,
            followUp: null,
        },
        researchRequests: [],
        ...overrides,
    };
}

export function createEvidenceService(result: ClaimResearchResult): Pick<
    EvidenceService,
    'researchClaim'
> & {
    researchClaim: ReturnType<typeof vi.fn<EvidenceService['researchClaim']>>;
} {
    return {
        researchClaim: vi.fn<EvidenceService['researchClaim']>().mockResolvedValue(result),
    };
}

export function createResearchCapability(
    result: InvestorResearchLookupResult,
): InvestorResearchCapability & {
    researchClaim: ReturnType<typeof vi.fn<InvestorResearchCapability['researchClaim']>>;
} {
    return {
        researchClaim: vi
            .fn<InvestorResearchCapability['researchClaim']>()
            .mockResolvedValue(result),
    };
}

export function createModelGateway(): ModelGateway & {
    invokeToolStepMock: ReturnType<
        typeof vi.fn<
            (
                request: StructuredToolCallingModelRequest<InvestorProposal>,
            ) => Promise<ModelToolResult<InvestorProposal>>
        >
    >;
} {
    const invokeToolStepMock =
        vi.fn<
            (
                request: StructuredToolCallingModelRequest<InvestorProposal>,
            ) => Promise<ModelToolResult<InvestorProposal>>
        >();

    return {
        invoke: async <Value>(): Promise<ModelResult<Value>> => {
            throw new Error('Unexpected structured model invocation.');
        },
        invokeToolStep: async <Value>(
            request: StructuredToolCallingModelRequest<Value>,
        ): Promise<ModelToolResult<Value>> =>
            (await invokeToolStepMock(
                request as StructuredToolCallingModelRequest<InvestorProposal>,
            )) as ModelToolResult<Value>,
        invokeToolStepMock,
    };
}

export function createEvidenceRecord(): EvidenceRecord {
    const retrievedAt = new Date('2026-01-02T03:04:05.000Z');

    return {
        evidenceClaim: {
            claimId: 'claim-id',
            createdAt: retrievedAt,
            evidenceItemId: 'evidence-item-id',
            id: 'evidence-claim-id',
            relationshipKind: 'supports',
        },
        evidenceItem: {
            createdAt: retrievedAt,
            evidenceKind: 'fact',
            id: 'evidence-item-id',
            sessionId: 'session-id',
            sourceId: 'source-id',
            statement: 'The source reports a relevant market measurement.',
        },
        source: {
            contentChecksum: 'checksum',
            createdAt: retrievedAt,
            id: 'source-id',
            publisher: 'Example Publisher',
            retrievedAt,
            sourceUrl: 'https://example.com/source',
            title: 'Example Source',
        },
    };
}

export function createResearchResult() {
    return {
        attempts: [
            {
                durationMs: 10,
                outcome: 'success' as const,
                provider: 'example',
                providerId: 'example-provider',
                resultCount: 1,
            },
        ],
        candidates: [
            {
                content: 'The source reports a relevant market measurement.',
                source: {
                    contentChecksum: 'candidate-checksum',
                    publisher: 'Example Publisher',
                    retrievedAt: new Date('2026-01-02T03:04:05.000Z'),
                    sourceUrl: 'https://example.com/candidate',
                    title: 'Candidate Source',
                },
            },
        ],
        claimId: 'claim-id',
        provider: 'example',
        providerId: 'example-provider',
    };
}
