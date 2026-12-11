import type { InvestorExecutionContext, InvestorProposal } from '@/server/investors/execution';
import { InvestorProposalInvalidError } from '@/server/investors/execution';
import { TuringError } from '@/server/platform/errors';

import type { InvestorExecutionOutcome, InvestorProposalValidationResult } from './contracts';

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
    const identityError = validateExecutionIdentity(outcome, context);
    if (identityError !== undefined) {
        return identityError;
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
        investorKey: outcome.investorKey,
        phase: outcome.phase,
        proposal: outcome.proposal,
        status: 'accepted',
    };
}

function validateExecutionIdentity(
    outcome: InvestorExecutionOutcome,
    context: InvestorExecutionContext,
): Extract<InvestorProposalValidationResult, { status: 'rejected' }> | undefined {
    if (
        outcome.investorDefinitionId !== context.investorDefinitionId ||
        outcome.investorKey !== context.investorKey ||
        outcome.phase !== context.phase
    ) {
        return {
            code: 'investor_execution_identity_mismatch',
            retryable: false,
            status: 'rejected',
        };
    }

    return undefined;
}

/** Ensures a completed proposal only refers to the current session snapshot. */
function assertProposalReferencesContext(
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
