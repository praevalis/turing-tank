import type { RefObject } from 'react';

import { getInvestorDefinition, type InvestorKey } from '../investors';
import type { Session } from '../types';

import { RecognitionDots } from './RecognitionDots';
import type { SessionStep } from './SessionPanel';

interface SessionDialogueProps {
    dialogueRef: RefObject<HTMLElement | null>;
    sessionStatus: Session['status'] | undefined;
    speaker: InvestorKey;
    step: SessionStep;
}

export function SessionDialogue({
    dialogueRef,
    sessionStatus,
    speaker,
    step,
}: SessionDialogueProps) {
    return (
        <section
            aria-live="polite"
            className="absolute top-18 left-4 z-10 w-[calc(100%-2rem)] rounded-[18px] border border-[#b59ab438] bg-[linear-gradient(145deg,#3b2d3bf5,#24232ff8_75%)] px-5 py-5 shadow-[0_16px_40px_#07080c66,inset_0_1px_#d5c0d014] after:absolute after:-bottom-2 after:left-[var(--dialogue-tail-x,50%)] after:size-4 after:rounded-[0_0_3px] after:border-r after:border-b after:border-[#b59ab438] after:bg-[#272430] after:content-[''] after:rotate-45 md:top-20 md:left-8 md:w-90 md:px-6"
            data-investor-dialogue
            ref={dialogueRef}
        >
            <span className="absolute -top-3 left-5 rounded-md bg-accent px-3 py-1 text-xs font-semibold text-ink shadow-plum">
                {getInvestorDefinition(speaker).label}
            </span>
            <p className="font-display text-base leading-6 md:text-lg md:leading-7">
                {getDialogue(step, sessionStatus)}
                {step === 'recognizing' && <RecognitionDots />}
            </p>
        </section>
    );
}

/** Returns the investor message for the current intake step. */
function getDialogue(step: SessionStep, sessionStatus: Session['status'] | undefined): string {
    if (step === 'recognizing') return 'Give us a moment to read your pitch.';
    if (step === 'handoff') {
        return sessionStatus === 'active'
            ? 'Your pitch is confirmed. The room is ready for the next step.'
            : 'Your pitch is ready for claim review.';
    }
    if (step === 'ask') {
        return 'How much are you raising, and what will that money help you achieve?';
    }
    if (step === 'terms') {
        return 'Do you have equity or valuation expectations? You can leave these blank if you are still exploring.';
    }
    return "Welcome. Tell us what you're building, who it's for, and how it helps them.";
}
