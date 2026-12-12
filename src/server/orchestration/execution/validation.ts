import type {
    InvestorConversationTurn,
    InvestorExecutionContext,
    InvestorProposal,
} from '@/server/investors/execution';
import { InvestorProposalInvalidError } from '@/server/investors/execution';
import { TuringError } from '@/server/platform/errors';

import { SessionGraphResultStaleError, SessionTurnConflictError } from '../errors';

import type { InvestorExecutionOutcome, InvestorProposalValidationResult } from './types';

/**
 * Validates one investor outcome against the fresh session snapshot at the application boundary.
 *
 * @param outcome Investor subgraph result to validate.
 * @param context Fresh read-only session context used for the execution.
 * @param currentSessionRevision Current application session revision at commit time.
 * @returns An accepted, failed, or rejected outcome without writing application state.
 */
export function validateInvestorExecutionOutcome(
    outcome: InvestorExecutionOutcome,
    context: InvestorExecutionContext,
    currentSessionRevision: string,
): InvestorProposalValidationResult {
    if (
        outcome.investorDefinitionId !== context.investorDefinitionId ||
        outcome.phase !== context.phase
    ) {
        return {
            code: 'investor_execution_identity_mismatch',
            retryable: false,
            status: 'rejected',
        };
    }

    if (
        outcome.inputSessionRevision !== context.sessionRevision ||
        currentSessionRevision !== context.sessionRevision
    ) {
        return {
            code: 'investor_proposal_stale',
            retryable: true,
            status: 'rejected',
        };
    }

    if (outcome.status === 'failed') {
        return {
            failure: outcome.failure,
            status: 'failed',
        };
    }

    try {
        assertProposalReferencesContext(outcome.proposal, context);
    } catch (error: unknown) {
        if (error instanceof TuringError) {
            return {
                code: error.code,
                retryable: error.kind === 'temporarily_unavailable',
                status: 'rejected',
            };
        }

        throw error;
    }

    return {
        inputSessionRevision: outcome.inputSessionRevision,
        investorDefinitionId: outcome.investorDefinitionId,
        phase: outcome.phase,
        proposal: outcome.proposal,
        status: 'accepted',
    };
}

/**
 * Ensures a proposal only refers to claims, evidence, and peers in its input context.
 * @param proposal The investor's proposal.
 * @param context The context supplied to the investor.
 * @throws InvestorProposalInvalidError If a reference is invalid or duplicated.
 */
export function assertProposalReferencesContext(
    proposal: InvestorProposal,
    context: InvestorExecutionContext,
): void {
    const currentClaims = new Set(context.claims.map(({ id }) => id));
    const researchClaimIds = new Set<string>();

    for (const request of proposal.researchRequests) {
        if (researchClaimIds.has(request.claimId) || !currentClaims.has(request.claimId)) {
            throw new InvestorProposalInvalidError();
        }

        researchClaimIds.add(request.claimId);
    }

    const evidenceById = new Map(
        context.evidence.map((evidence) => [evidence.evidenceItemId, evidence] as const),
    );
    const evidenceIds = new Set<string>();

    for (const reference of proposal.assessment.supportingEvidence) {
        if (evidenceIds.has(reference.evidenceItemId)) {
            throw new InvestorProposalInvalidError();
        }

        const evidence = evidenceById.get(reference.evidenceItemId);
        if (
            evidence === undefined ||
            evidence.sessionId !== context.sessionId ||
            !currentClaims.has(evidence.claimId)
        ) {
            throw new InvestorProposalInvalidError();
        }

        evidenceIds.add(reference.evidenceItemId);
    }

    const targetInvestorKey = proposal.interaction.anchorChallenge?.targetInvestorKey;
    if (
        targetInvestorKey !== null &&
        targetInvestorKey !== undefined &&
        !context.panel.some(
            ({ investorKey }) =>
                investorKey === targetInvestorKey && investorKey !== context.investorKey,
        )
    ) {
        throw new InvestorProposalInvalidError();
    }
}

/**
 * Ensures a graph result still belongs to the application snapshot that authorized it.
 *
 * @param resultSnapshot Snapshot identity returned by the graph.
 * @param expectedSessionId Session whose command produced the graph result.
 * @param expectedRevision Revision read before graph execution.
 * @param currentRevision Revision locked during the commit.
 * @throws {SessionGraphResultStaleError} When the graph result is not for the authorized revision.
 */
export function assertGraphResultRevision(
    resultSnapshot: {
        sessionId?: unknown;
        sessionRevision?: unknown;
    } | null,
    expectedSessionId: string,
    expectedRevision: bigint,
    currentRevision: bigint,
): void {
    if (
        resultSnapshot?.sessionId !== expectedSessionId ||
        resultSnapshot.sessionRevision !== expectedRevision.toString() ||
        currentRevision !== expectedRevision
    ) {
        throw new SessionGraphResultStaleError();
    }
}

/**
 * Ensures graph conversation output preserves all conversation already committed by the session.
 *
 * @param persisted Conversation represented by the command snapshot.
 * @param current Conversation returned by the graph.
 * @throws {SessionGraphResultStaleError} When graph output rewrites committed conversation.
 */
export function assertConversationPrefix(
    persisted: ReadonlyArray<InvestorConversationTurn>,
    current: ReadonlyArray<InvestorConversationTurn>,
): void {
    if (current.length < persisted.length) {
        throw new SessionGraphResultStaleError();
    }

    for (const [index, turn] of persisted.entries()) {
        if (JSON.stringify(turn) !== JSON.stringify(current[index])) {
            throw new SessionGraphResultStaleError();
        }
    }
}

/**
 * Ensures a founder response targets the investor currently presented by the session graph.
 *
 * @param checkpoint Checkpoint values read before accepting the response.
 * @param investorDefinitionId Investor definition named by the founder response.
 * @throws {SessionTurnConflictError} When the checkpoint is not presenting that investor.
 */
export function assertCurrentInvestorTurn(
    checkpoint: {
        activeTurn?: unknown;
        phase?: unknown;
    },
    investorDefinitionId: string,
): void {
    const activeTurn = checkpoint.activeTurn;
    if (
        checkpoint.phase !== 'questioning' ||
        typeof activeTurn !== 'object' ||
        activeTurn === null ||
        !('investorDefinitionId' in activeTurn) ||
        activeTurn.investorDefinitionId !== investorDefinitionId
    ) {
        throw new SessionTurnConflictError();
    }
}
