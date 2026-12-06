import { useEffect, useState } from 'react';
import type { ChangeEvent, RefObject } from 'react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

import type { Pitch, Session } from '../types';

import { SessionPanelShell } from './SessionPanelShell';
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

export type SessionStep = 'pitch' | 'ask' | 'terms' | 'recognizing' | 'claims' | 'handoff';

interface PitchIntakePanelProps {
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

export function PitchIntakePanel({
    disabled,
    errorMessage,
    onContinue,
    onInteraction,
    onStepChange,
    panelHeight,
    panelRef,
    pitch,
    session,
}: PitchIntakePanelProps) {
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
        <SessionPanelShell
            ariaBusy={disabled}
            ariaLabel="Pitch preparation panel"
            compact={compact}
            footer={
                <footer
                    className={cn(
                        'mt-auto flex shrink-0 items-center justify-between gap-2 px-8 pt-3 pb-8 md:px-12 md:pt-4 md:pb-8 max-md:flex-wrap',
                    )}
                >
                    {step !== 'pitch' && (
                        <Button
                            disabled={disabled}
                            onClick={handleBack}
                            size="sm"
                            variant="secondary"
                        >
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
            }
            panelHeight={panelHeight}
            panelRef={panelRef}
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
                    onTermsChange={(event) => handleFieldChange('terms', event.currentTarget.value)}
                    terms={form.terms}
                />
            )}
        </SessionPanelShell>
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
