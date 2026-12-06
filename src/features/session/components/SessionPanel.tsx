import { useEffect, useState } from 'react';
import type { ChangeEvent, RefObject } from 'react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

import type { Pitch, Session } from '../types';

import { AskStep } from './steps/AskStep';
import { PitchStep } from './steps/PitchStep';
import { TermsStep } from './steps/TermsStep';

export interface SessionFormValues {
    amount: string;
    currency: string;
    equity: string;
    pitchText: string;
    terms: string;
    use: string;
}

export type SessionStep = 'pitch' | 'ask' | 'terms' | 'recognizing' | 'handoff';

interface SessionPanelProps {
    disabled: boolean;
    errorMessage: string | undefined;
    onContinue: (
        step: SessionStep,
        form: SessionFormValues,
        deckFile: File | undefined,
    ) => Promise<boolean>;
    onInteraction: () => void;
    onStepChange: (step: SessionStep) => void;
    panelHeight: number | undefined;
    panelRef: RefObject<HTMLElement | null>;
    pitch: Pitch | null;
    session: Session;
}

const initialFormValues: SessionFormValues = {
    amount: '',
    currency: 'USD',
    equity: '',
    pitchText: '',
    terms: '',
    use: '',
};

/** Hydrates the panel draft from the pitch returned by the session API. */
function valuesFromPitch(currentPitch: Pitch): SessionFormValues {
    return {
        amount: currentPitch.fundraisingAmount ?? '',
        currency: currentPitch.fundraisingCurrency ?? 'USD',
        equity: currentPitch.equityPercentage ?? '',
        pitchText: currentPitch.textInput ?? '',
        terms: currentPitch.valuationTerms ?? '',
        use: currentPitch.fundraisingUse ?? '',
    };
}

export function SessionPanel({
    disabled,
    errorMessage,
    onContinue,
    onInteraction,
    onStepChange,
    panelHeight,
    panelRef,
    pitch,
    session,
}: SessionPanelProps) {
    const [deckFile, setDeckFile] = useState<File>();
    const [form, setForm] = useState<SessionFormValues>(() =>
        pitch === null ? initialFormValues : valuesFromPitch(pitch),
    );
    const [step, setStep] = useState<SessionStep>(() => getInitialStep(session, pitch));
    const compact = panelHeight === 332;

    useEffect(() => {
        onStepChange(step);
    }, [onStepChange, step]);

    function handleDeckChange(file: File | undefined) {
        setDeckFile(file);
        onInteraction();
    }

    function handleFieldChange(field: keyof SessionFormValues, value: string) {
        setForm((current) => ({ ...current, [field]: value }));
        onInteraction();
    }

    function handleTextChange(event: ChangeEvent<HTMLTextAreaElement>) {
        handleFieldChange('pitchText', event.currentTarget.value);
    }

    function changeStep(nextStep: SessionStep) {
        setStep(nextStep);
        onStepChange(nextStep);
    }

    function handleBack() {
        changeStep(step === 'terms' ? 'ask' : 'pitch');
    }

    async function handleContinue() {
        if (disabled) {
            return;
        }

        const nextStep = getNextStep(step);
        if (step === 'terms') {
            changeStep('recognizing');
        }

        const succeeded = await onContinue(step, form, deckFile);
        if (succeeded) {
            changeStep(nextStep);
        } else if (step === 'terms') {
            changeStep('terms');
        }
    }

    return (
        <section
            aria-busy={disabled}
            aria-label="Pitch preparation panel"
            className="absolute top-[min(45dvh,26.25rem)] right-3 bottom-3 left-3 z-20 flex flex-col rounded-xl bg-gradient-to-br from-[#463546fa] via-[#302735fc] to-[#20212bfc] shadow-[0_32px_64px_#07080cb3,0_6px_0_#11141ccc,inset_0_1px_#d5c0d066,inset_1px_0_#b59ab426,inset_-1px_0_#b59ab41a] before:pointer-events-none before:absolute before:inset-2 before:rounded-md before:shadow-[inset_0_0_0_1px_#b59ab42b] max-md:top-auto md:right-auto md:left-1/2 md:w-full md:max-w-4xl md:-translate-x-1/2"
            ref={panelRef}
            style={{ height: panelHeight === undefined ? undefined : `${panelHeight}px` }}
        >
            <div
                className={cn(
                    'relative min-h-0 flex-1 overflow-y-auto p-8 pb-4 md:p-12 md:pb-6',
                    compact && 'p-6 pb-3',
                )}
            >
                {step === 'pitch' && (
                    <PitchStep
                        compact={compact}
                        deckFile={deckFile}
                        disabled={disabled}
                        errorMessage={errorMessage}
                        onDeckChange={handleDeckChange}
                        onTextChange={handleTextChange}
                        pitch={pitch}
                        value={form.pitchText}
                    />
                )}
                {step === 'ask' && (
                    <AskStep
                        amount={form.amount}
                        compact={compact}
                        currency={form.currency}
                        disabled={disabled}
                        errorMessage={errorMessage}
                        onAmountChange={(event) =>
                            handleFieldChange('amount', event.currentTarget.value)
                        }
                        onCurrencyChange={(currency) => handleFieldChange('currency', currency)}
                        onUseChange={(event) => handleFieldChange('use', event.currentTarget.value)}
                        use={form.use}
                    />
                )}
                {step === 'terms' && (
                    <TermsStep
                        compact={compact}
                        disabled={disabled}
                        equity={form.equity}
                        errorMessage={errorMessage}
                        onEquityChange={(event) =>
                            handleFieldChange('equity', event.currentTarget.value)
                        }
                        onTermsChange={(event) =>
                            handleFieldChange('terms', event.currentTarget.value)
                        }
                        terms={form.terms}
                    />
                )}
            </div>
            <footer className="mt-auto flex shrink-0 items-center justify-between gap-2 px-8 pt-3 pb-8 md:px-12 md:pt-4 md:pb-8 max-md:flex-wrap">
                {step !== 'pitch' && (
                    <Button disabled={disabled} onClick={handleBack} size="sm" variant="secondary">
                        Back
                    </Button>
                )}
                <Button
                    className={cn(step === 'pitch' && 'ml-auto', 'max-md:flex-1')}
                    disabled={disabled}
                    onClick={() => void handleContinue()}
                    size="sm"
                >
                    {disabled ? 'Saving' : step === 'terms' ? 'Review pitch' : 'Continue'}
                </Button>
            </footer>
        </section>
    );
}

function getInitialStep(currentSession: Session, currentPitch: Pitch | null): SessionStep {
    if (currentSession.status !== 'intake') return 'handoff';
    if (
        currentPitch === null ||
        (currentPitch.textInput === null && currentPitch.deckAssetId === null)
    ) {
        return 'pitch';
    }
    if (
        currentPitch.fundraisingAmount === null ||
        currentPitch.fundraisingCurrency === null ||
        currentPitch.fundraisingUse === null
    ) {
        return 'ask';
    }
    return 'terms';
}

function getNextStep(currentStep: SessionStep): SessionStep {
    if (currentStep === 'pitch') return 'ask';
    if (currentStep === 'ask') return 'terms';
    return 'handoff';
}
