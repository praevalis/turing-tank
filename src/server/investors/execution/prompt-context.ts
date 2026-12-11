import type {
    InvestorClaimContext,
    InvestorConversationTurn,
    InvestorCurrentAssessment,
    InvestorEvidenceContext,
    InvestorPitchContext,
    InvestorPanelMemberContext,
} from './context';

/**
 * Formats shared pitch context for an investor prompt.
 *
 * @param pitch Read-only pitch context supplied to the investor.
 * @returns Human-readable pitch context without execution identifiers.
 */
export function formatInvestorPitch(pitch: InvestorPitchContext): string {
    return [
        `Fundraising amount: ${pitch.fundraisingAmount ?? 'not provided'}`,
        `Fundraising currency: ${pitch.fundraisingCurrency ?? 'not provided'}`,
        `Fundraising use: ${pitch.fundraisingUse ?? 'not provided'}`,
        `Valuation terms: ${pitch.valuationTerms ?? 'not provided'}`,
        `Founder pitch: ${pitch.textInput ?? 'not provided'}`,
    ].join('\n');
}

/**
 * Formats founder claims for an investor prompt.
 *
 * @param claims Confirmed claims available to the investor run.
 * @returns Claims with their identifiers and kinds, or an explicit empty-state message.
 */
export function formatInvestorClaims(claims: ReadonlyArray<InvestorClaimContext>): string {
    if (claims.length === 0) {
        return 'No claims are available.';
    }

    return claims
        .map((claim) => `- ${claim.id} [${claim.claimKind}]: ${claim.claimText}`)
        .join('\n');
}

/**
 * Formats the pinned panel identities available for optional anchor targeting.
 *
 * @param panel Pinned investor identities in the current session.
 * @param currentInvestorKey Investor key whose prompt is being built.
 * @returns Peer investor keys, or an explicit empty-state message.
 */
export function formatInvestorPanel(
    panel: ReadonlyArray<InvestorPanelMemberContext>,
    currentInvestorKey: string,
): string {
    const peers = panel.filter(({ investorKey }) => investorKey !== currentInvestorKey);
    if (peers.length === 0) {
        return 'No peer investors are available for an anchor challenge.';
    }

    return peers.map(({ investorKey }) => `- ${investorKey}`).join('\n');
}

/**
 * Formats the current investor assessment supplied by orchestration.
 *
 * @param assessment Current accepted assessment, or the initial empty assessment.
 * @returns The current assessment or an explicit initial-assessment message.
 */
export function formatInvestorCurrentAssessment(assessment: InvestorCurrentAssessment): string {
    if (assessment.currentPosition === null) {
        return 'No prior assessment is available; produce the first current assessment.';
    }

    return `Current position: ${assessment.currentPosition}\nCurrent confidence: ${assessment.confidence}`;
}

/**
 * Formats accepted evidence for an investor prompt.
 *
 * @param evidence Accepted evidence available to the investor run.
 * @returns Evidence statements with provenance and proposal-reference identifiers, or an explicit empty-state message.
 */
export function formatInvestorEvidence(evidence: ReadonlyArray<InvestorEvidenceContext>): string {
    if (evidence.length === 0) {
        return 'No accepted evidence is available.';
    }

    return evidence
        .map(
            (item) =>
                `- ${item.evidenceItemId} [${item.evidenceKind}, ${item.relationshipKind}] for claim ${item.claimId}: ${item.statement} (${item.source.title}, ${item.source.publisher}, ${item.source.sourceUrl})`,
        )
        .join('\n');
}

/**
 * Formats the conversation history for an investor prompt.
 *
 * @param conversation Conversation turns available to the investor run.
 * @returns Conversation turns in chronological input order, or an explicit empty-state message.
 */
export function formatInvestorConversation(
    conversation: ReadonlyArray<InvestorConversationTurn>,
): string {
    if (conversation.length === 0) {
        return 'No conversation has occurred yet.';
    }

    return conversation
        .map((turn) => {
            if (turn.actor === 'founder') {
                return `- founder: ${turn.text}`;
            }

            return `- ${turn.investorKey}: ${turn.text}`;
        })
        .join('\n');
}

/**
 * Formats policy values as prompt bullets.
 *
 * @param values Policy values to render.
 * @returns One dash-prefixed prompt line for each value.
 */
export function formatPromptBullets(values: ReadonlyArray<string>): ReadonlyArray<string> {
    return values.map((value) => `- ${value}`);
}
