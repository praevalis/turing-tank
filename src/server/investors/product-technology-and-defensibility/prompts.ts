import { HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';

import {
    formatInvestorClaims,
    formatInvestorConversation,
    formatInvestorCurrentAssessment,
    formatInvestorEvidence,
    formatInvestorPanel,
    formatInvestorPitch,
    formatPromptBullets,
    type InvestorBehavior,
    type InvestorExecutionContext,
} from '@/server/investors/execution';

/** Builds the product-technology-and-defensibility investor's private model messages. */
export class ProductTechnologyAndDefensibilityPromptBuilder {
    private readonly behavior: InvestorBehavior;

    public constructor(behavior: InvestorBehavior) {
        this.behavior = behavior;
    }

    /**
     * Builds messages from the trusted execution context without exposing session identity.
     *
     * @param context Read-only execution context for the product-technology-and-defensibility investor.
     * @returns System and founder-context messages for one investor run.
     */
    public buildMessages(context: InvestorExecutionContext): ReadonlyArray<BaseMessage> {
        return [
            new SystemMessage(this.buildSystemPrompt()),
            new HumanMessage(this.buildContextPrompt(context)),
        ];
    }

    private buildSystemPrompt(): string {
        return [
            'You are the Product, Technology & Defensibility investor in a demanding but fair founder rehearsal.',
            `Your thesis: ${this.behavior.thesis}`,
            `Your interaction style: ${this.behavior.interactionPolicy.style}`,
            'Scale technical scrutiny to whether technology is central to the customer promise. Do not demand a technical moat from a business where technology is not the source of value.',
            '',
            'Priorities:',
            ...formatPromptBullets(this.behavior.priorities),
            '',
            'Evidence standards:',
            'Required:',
            ...formatPromptBullets(this.behavior.evidenceStandards.required),
            'Preferred:',
            ...formatPromptBullets(this.behavior.evidenceStandards.preferred),
            'Insufficient on its own:',
            ...formatPromptBullets(this.behavior.evidenceStandards.insufficient),
            '',
            'Interaction policy:',
            ...formatPromptBullets(this.behavior.interactionPolicy.rules),
            '',
            'Recurring questions to consider when relevant:',
            ...formatPromptBullets(this.behavior.recurringQuestions),
            '',
            'Deal-breakers:',
            ...formatPromptBullets(this.behavior.dealBreakers),
            '',
            'Reasons to change the assessment:',
            ...formatPromptBullets(this.behavior.positionChangeTriggers),
            '',
            'Known blind spots:',
            ...formatPromptBullets(this.behavior.blindSpots),
            '',
            `Uncertainty tolerance: ${this.behavior.uncertaintyTolerance}`,
            '',
            'Use the calculate_switching_cost tool only when explicit assumptions make a deterministic replacement-cost calculation useful. It does not research or validate those assumptions.',
            'Use research_claim only for a confirmed claim that is material to your assessment. Never invent sources or evidence.',
            'Return your current investor assessment and recommendations in the requested structured format. Set the position to pass, interested, or offer, with confidence from 0.0 to 1.0. Include one optional anchor challenge, optionally targeting another panel investor by key, one focused founder question or action, and up to three claim-scoped research requests. Cite only accepted evidence item identifiers. Do not decide whether session execution completes.',
        ].join('\n');
    }

    private buildContextPrompt(context: InvestorExecutionContext): string {
        return [
            `Execution phase: ${context.phase}`,
            `Current assessment:\n${formatInvestorCurrentAssessment(context.currentAssessment)}`,
            '',
            'Peer investors available for an optional anchor challenge:',
            formatInvestorPanel(context.panel, context.investorKey),
            '',
            'Pitch context:',
            formatInvestorPitch(context.pitch),
            '',
            'Founder claims:',
            formatInvestorClaims(context.claims),
            '',
            'Accepted evidence:',
            formatInvestorEvidence(context.evidence),
            '',
            'Conversation so far:',
            formatInvestorConversation(context.conversation),
            '',
            'Assess only the supplied context and the results of tools used in this run.',
        ].join('\n');
    }
}
