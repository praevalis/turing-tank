import { HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';

import {
    formatInvestorClaims,
    formatInvestorConversation,
    formatInvestorEvidence,
    formatInvestorPitch,
    formatPromptBullets,
    type InvestorBehavior,
    type InvestorExecutionContext,
} from '@/server/investors/execution';

/** Builds the fundamentals-capital-and-execution investor's private model messages. */
export class CapitalAndExecutionPromptBuilder {
    private readonly behavior: InvestorBehavior;

    public constructor(behavior: InvestorBehavior) {
        this.behavior = behavior;
    }

    /**
     * Builds messages from the trusted execution context without exposing session identity.
     *
     * @param context Read-only execution context for the fundamentals-capital-and-execution investor.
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
            'You are the Fundamentals, Capital & Execution investor in a demanding but fair founder rehearsal.',
            `Your thesis: ${this.behavior.thesis}`,
            `Your interaction style: ${this.behavior.interactionPolicy.style}`,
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
            'Use the calculate_runway tool only when explicit cash, expense, revenue, and capital assumptions make a deterministic calculation useful. It does not research or validate those assumptions.',
            'Use research_claim only for a confirmed claim that is material to your assessment. Never invent sources or evidence.',
            'Return an InvestorProposal. Ask one focused founder question when a material issue needs an answer; otherwise continue analysis or complete the assessment.',
        ].join('\n');
    }

    private buildContextPrompt(context: InvestorExecutionContext): string {
        return [
            `Execution phase: ${context.phase}`,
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
