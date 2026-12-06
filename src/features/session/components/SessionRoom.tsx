'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { useAuth } from '@/stores/auth-store';
import { SessionProvider, useSession } from '@/stores/session-store';

import { isSessionInvalid, toUserMessage } from '../errors';
import { getInvestorDefinition, type InvestorKey } from '../investors';

import { ClaimReviewPanel } from './claims/ClaimReviewPanel';
import { InvestorRoomScene } from './InvestorRoomScene';
import { LoadingStage } from './LoadingStage';
import { PitchIntakePanel, type SessionFormValues, type SessionStep } from './PitchIntakePanel';
import { SessionClock } from './SessionClock';
import { SessionDialogue } from './SessionDialogue';

interface SessionRoomProps {
    sessionId: string;
}

export function SessionRoom({ sessionId }: SessionRoomProps) {
    const { refresh } = useAuth();
    const handleSessionInvalid = useCallback(() => {
        void refresh();
    }, [refresh]);

    return (
        <SessionProvider onSessionInvalid={handleSessionInvalid} sessionId={sessionId}>
            <SessionRoomContent onSessionInvalid={handleSessionInvalid} />
        </SessionProvider>
    );
}

interface SessionRoomContentProps {
    onSessionInvalid: () => void;
}

function SessionRoomContent({ onSessionInvalid }: SessionRoomContentProps) {
    const clockRef = useRef<HTMLDivElement>(null);
    const dialogueRef = useRef<HTMLElement>(null);
    const panelRef = useRef<HTMLElement>(null);
    const [inlineError, setInlineError] = useState<string>();
    const [panelHeight, setPanelHeight] = useState<number>();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [openingStage, setOpeningStage] = useState<
        'visible' | 'exiting' | 'dialogue' | 'complete'
    >('visible');
    const [sceneReady, setSceneReady] = useState(false);
    const [activeStep, setActiveStep] = useState<SessionStep>('pitch');
    const {
        createPitch,
        errorMessage: loadError,
        isLoading,
        pitch,
        approvePitch,
        refresh,
        replaceDeck,
        session,
        submitPitch,
        updatePitch,
    } = useSession();

    const canOpen = !isLoading && session !== null && sceneReady;

    useEffect(() => {
        if (!canOpen) {
            return undefined;
        }

        const openingFrame = window.requestAnimationFrame(() => {
            setOpeningStage('exiting');
        });
        const stageTimer = window.setTimeout(() => {
            setOpeningStage('dialogue');
        }, 500);
        const panelTimer = window.setTimeout(() => {
            setOpeningStage('complete');
        }, 2200);

        return () => {
            window.cancelAnimationFrame(openingFrame);
            window.clearTimeout(stageTimer);
            window.clearTimeout(panelTimer);
        };
    }, [canOpen]);

    useEffect(() => {
        function updatePanelHeight() {
            setPanelHeight(window.innerWidth < 768 ? 300 : window.innerHeight <= 700 ? 332 : 378);
        }

        updatePanelHeight();
        window.addEventListener('resize', updatePanelHeight);
        return () => window.removeEventListener('resize', updatePanelHeight);
    }, []);

    const handleStepChange = useCallback((nextStep: SessionStep) => {
        setActiveStep(nextStep);
    }, []);

    if (!isLoading && loadError !== undefined) {
        return (
            <main className="grid min-h-dvh place-items-center bg-canvas px-5 py-12 text-ink md:px-8">
                <section className="w-full max-w-xl rounded-xl bg-surface p-8 shadow-surface md:p-12">
                    <h1 className="font-display text-4xl leading-none md:text-5xl">
                        The room is unavailable
                    </h1>
                    <p className="mt-4 text-ink-muted">{loadError}</p>
                    <Button className="mt-8" onClick={handleRefresh} size="md">
                        Try again
                    </Button>
                </section>
            </main>
        );
    }

    const displayStep = session?.status === 'intake' ? activeStep : 'handoff';
    const currentSpeaker: InvestorKey =
        displayStep === 'ask' || displayStep === 'terms'
            ? 'capital-and-execution'
            : 'market-and-growth';
    const showConversation = canOpen;
    const showLoadingStage = !canOpen || openingStage === 'visible' || openingStage === 'exiting';
    const loadingStageExiting = canOpen && openingStage === 'exiting';
    const showPanel =
        canOpen && openingStage === 'complete' && !isSubmitting && session?.status === 'intake';
    const showClaimReview =
        canOpen &&
        openingStage === 'complete' &&
        !isSubmitting &&
        session?.status === 'review' &&
        pitch !== null;

    function handlePanelInteraction() {
        setInlineError(undefined);
    }

    function handleSceneReady() {
        setSceneReady(true);
    }

    async function handleRefresh() {
        setOpeningStage('visible');
        await refresh();
    }

    async function handleContinue(
        currentStep: SessionStep,
        formValues: SessionFormValues,
        deckFile: File | undefined,
    ): Promise<boolean> {
        if (!canOpen || openingStage !== 'complete' || isSubmitting) {
            return false;
        }

        setInlineError(undefined);
        setIsSubmitting(true);

        try {
            if (currentStep === 'pitch') {
                await savePitchSource(formValues, deckFile);
            } else if (currentStep === 'ask') {
                await saveFundraisingAsk(formValues);
            } else if (currentStep === 'terms') {
                await saveTermsAndSubmit(formValues);
            }
            setIsSubmitting(false);
            return true;
        } catch (error: unknown) {
            if (isSessionInvalid(error)) {
                setIsSubmitting(false);
                return false;
            }
            setIsSubmitting(false);
            setInlineError(toUserMessage(error));
            return false;
        }
    }

    async function savePitchSource(
        formValues: SessionFormValues,
        selectedDeckFile: File | undefined,
    ) {
        const textInput = formValues.pitchText.trim();
        const hasExistingDeck = pitch !== null && pitch.deckAssetId !== null;
        const hasSource = textInput.length > 0 || selectedDeckFile !== undefined || hasExistingDeck;
        if (!hasSource) {
            throw new Error('Add a short pitch or choose a PDF before continuing.');
        }

        if (pitch === null) {
            await createPitch(textInput, selectedDeckFile);
            return;
        }

        if (selectedDeckFile !== undefined) {
            await replaceDeck(selectedDeckFile);
        }
        if (textInput !== (pitch.textInput ?? '')) {
            await updatePitch({ textInput: textInput.length === 0 ? null : textInput });
        }
    }

    async function saveFundraisingAsk(formValues: SessionFormValues) {
        const amount = formValues.amount.trim();
        const use = formValues.use.trim();
        if (!/^\d+(?:\.\d+)?$/.test(amount) || Number(amount) <= 0) {
            throw new Error('Enter a positive amount.');
        }
        if (use.length === 0) {
            throw new Error('Describe how you will use the funds.');
        }

        await updatePitch({
            fundraisingAmount: amount,
            fundraisingCurrency: formValues.currency,
            fundraisingUse: use,
        });
    }

    async function saveTermsAndSubmit(formValues: SessionFormValues) {
        const equity = formValues.equity.trim();
        if (
            equity.length > 0 &&
            (!/^\d+(?:\.\d+)?$/.test(equity) || Number(equity) < 0 || Number(equity) > 100)
        ) {
            throw new Error('Use a percentage from 0 to 100.');
        }

        await updatePitch({
            equityPercentage: equity.length === 0 ? null : equity,
            valuationTerms: formValues.terms.trim().length === 0 ? null : formValues.terms.trim(),
        });
        await submitPitch();
    }

    return (
        <main
            aria-label="Your rehearsal room"
            className="relative isolate h-dvh overflow-hidden bg-[radial-gradient(ellipse_at_50%_25%,#493849_0%,#25212d_28%,#10141b_65%)] text-ink"
        >
            <InvestorRoomScene
                clockRef={clockRef}
                dialogueRef={dialogueRef}
                onReady={handleSceneReady}
                panelRef={panelRef}
                speakerIndex={getInvestorDefinition(currentSpeaker).chairIndex}
            />
            {showConversation && (
                <>
                    <SessionClock clockRef={clockRef} />
                    <SessionDialogue
                        dialogueRef={dialogueRef}
                        sessionStatus={session?.status}
                        speaker={currentSpeaker}
                        step={displayStep}
                    />
                </>
            )}
            {showLoadingStage && <LoadingStage exiting={loadingStageExiting} />}
            {showPanel && session !== null && (
                <PitchIntakePanel
                    disabled={isSubmitting}
                    errorMessage={inlineError}
                    onContinue={handleContinue}
                    onInteraction={handlePanelInteraction}
                    onStepChange={handleStepChange}
                    panelHeight={panelHeight}
                    panelRef={panelRef}
                    pitch={pitch}
                    session={session}
                />
            )}
            {showClaimReview && pitch !== null && session !== null && (
                <ClaimReviewPanel
                    onApprove={approvePitch}
                    onSessionInvalid={onSessionInvalid}
                    panelHeight={panelHeight}
                    panelRef={panelRef}
                    pitchId={pitch.id}
                />
            )}
        </main>
    );
}
