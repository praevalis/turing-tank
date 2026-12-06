'use client';

import { useCallback, useEffect, useState } from 'react';
import type { RefObject } from 'react';

import { Button } from '@/components/ui/Button';
import { InlineError } from '@/components/ui/InlineError';
import {
    correctClaim as correctClaimApi,
    listClaims,
    rejectClaim as rejectClaimApi,
} from '@/features/session/api';
import { isSessionInvalid, toUserMessage } from '@/features/session/errors';
import { cn } from '@/utils/cn';

import type { Claim } from '../../types';
import { SessionPanelShell } from '../SessionPanelShell';

import { ClaimCard } from './ClaimCard';
import { ClaimNavigation } from './ClaimNavigation';

interface ClaimReviewPanelProps {
    onApprove: () => Promise<void>;
    onSessionInvalid: () => void;
    panelHeight: number | undefined;
    panelRef: RefObject<HTMLElement | null>;
    pitchId: string;
}

type ReviewLoadState =
    | { status: 'loading' }
    | { claims: ReadonlyArray<Claim>; status: 'ready' }
    | { errorMessage: string; status: 'error' };

type ClaimMutation = 'idle' | 'correcting' | 'rejecting' | 'approving';

export function ClaimReviewPanel({
    onApprove,
    onSessionInvalid,
    panelHeight,
    panelRef,
    pitchId,
}: ClaimReviewPanelProps) {
    const compact = panelHeight === 300 || panelHeight === 332;
    const [loadState, setLoadState] = useState<ReviewLoadState>({ status: 'loading' });
    const [selectedClaimId, setSelectedClaimId] = useState<string>();
    const [editingClaimId, setEditingClaimId] = useState<string>();
    const [correctionText, setCorrectionText] = useState('');
    const [mutation, setMutation] = useState<ClaimMutation>('idle');
    const [inlineError, setInlineError] = useState<string>();

    const load = useCallback(
        async (isCancelled?: () => boolean) => {
            setLoadState({ status: 'loading' });
            setInlineError(undefined);

            try {
                const claims = await listClaims(pitchId);
                if (isCancelled?.() === true) return;
                setLoadState({ claims, status: 'ready' });
                setSelectedClaimId(getCurrentClaims(claims)[0]?.id);
            } catch (error: unknown) {
                if (isCancelled?.() === true) return;
                if (isSessionInvalid(error)) {
                    onSessionInvalid();
                    return;
                }
                setLoadState({ errorMessage: toUserMessage(error), status: 'error' });
            }
        },
        [onSessionInvalid, pitchId],
    );

    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => load(() => cancelled));
        return () => {
            cancelled = true;
        };
    }, [load]);

    const claims = loadState.status === 'ready' ? getCurrentClaims(loadState.claims) : [];
    const effectiveSelectedClaimId = selectedClaimId ?? claims[0]?.id;
    const selectedIndex = claims.findIndex((claim) => claim.id === effectiveSelectedClaimId);
    const selectedClaim = selectedIndex >= 0 ? claims[selectedIndex] : claims[0];
    const isBusy = mutation !== 'idle' || loadState.status === 'loading';

    function handleSelectClaim(claim: Claim) {
        setSelectedClaimId(claim.id);
        setEditingClaimId(undefined);
        setInlineError(undefined);
    }

    function beginCorrection(claim: Claim) {
        setSelectedClaimId(claim.id);
        setEditingClaimId(claim.id);
        setCorrectionText(claim.claimText);
        setInlineError(undefined);
    }

    function cancelCorrection() {
        setEditingClaimId(undefined);
        setCorrectionText('');
    }

    async function saveCorrection() {
        if (selectedClaim === undefined || correctionText.trim().length === 0 || isBusy) {
            if (correctionText.trim().length === 0) {
                setInlineError('Enter a corrected claim before saving it.');
            }
            return;
        }

        setMutation('correcting');
        setInlineError(undefined);
        try {
            const successor = await correctClaimApi(
                pitchId,
                selectedClaim.id,
                correctionText.trim(),
            );
            if (loadState.status === 'ready') {
                setLoadState({
                    claims: replaceClaimWithSuccessor(loadState.claims, selectedClaim, successor),
                    status: 'ready',
                });
            }
            setSelectedClaimId(successor.id);
            cancelCorrection();
        } catch (error: unknown) {
            handleMutationError(error);
        } finally {
            setMutation('idle');
        }
    }

    async function rejectSelectedClaim() {
        if (selectedClaim === undefined || isBusy) return;

        setMutation('rejecting');
        setInlineError(undefined);
        try {
            const rejected = await rejectClaimApi(pitchId, selectedClaim.id);
            if (loadState.status === 'ready') {
                setLoadState({
                    claims: replaceClaim(loadState.claims, rejected),
                    status: 'ready',
                });
            }
        } catch (error: unknown) {
            handleMutationError(error);
        } finally {
            setMutation('idle');
        }
    }

    async function approve() {
        if (isBusy) return;
        if (!claims.some((claim) => claim.confirmationStatus !== 'rejected')) {
            setInlineError('Keep at least one claim before confirming your pitch.');
            return;
        }

        setMutation('approving');
        setInlineError(undefined);
        try {
            await onApprove();
        } catch (error: unknown) {
            handleMutationError(error);
            setMutation('idle');
        }
    }

    function handlePrimaryAction() {
        if (loadState.status === 'error') {
            void load();
            return;
        }
        void approve();
    }

    function handleMutationError(error: unknown) {
        if (isSessionInvalid(error)) {
            onSessionInvalid();
            return;
        }
        setInlineError(toUserMessage(error));
    }

    return (
        <SessionPanelShell
            ariaBusy={isBusy}
            ariaLabel="Claim review panel"
            bodyClassName="pb-0 md:pb-0"
            compact={compact}
            footer={
                <footer className="mt-auto flex shrink-0 items-center justify-end gap-2 px-8 pt-3 pb-8 md:px-12 md:pt-4 md:pb-8 max-md:flex-wrap">
                    <Button
                        className="max-md:flex-1"
                        disabled={isBusy}
                        onClick={handlePrimaryAction}
                        size="sm"
                    >
                        {mutation === 'approving'
                            ? 'Confirming'
                            : loadState.status === 'loading'
                              ? 'Loading'
                              : loadState.status === 'error'
                                ? 'Retry review'
                                : 'Confirm pitch'}
                    </Button>
                </footer>
            }
            fitContent
            panelHeight={undefined}
            panelRef={panelRef}
        >
            <section aria-labelledby="claim-review-title">
                <h2
                    className={cn(
                        'mb-3 font-display text-3xl leading-9 max-md:hidden',
                        compact && 'mb-6 text-2xl leading-7',
                    )}
                    id="claim-review-title"
                >
                    Is this what you meant?
                </h2>
                {loadState.status === 'loading' && (
                    <div
                        className="grid min-h-28 place-items-center text-sm text-ink-muted"
                        role="status"
                    >
                        Reading the claims in your pitch…
                    </div>
                )}
                {loadState.status === 'error' && (
                    <div className="min-h-28">
                        <InlineError>{loadState.errorMessage}</InlineError>
                    </div>
                )}
                {loadState.status === 'ready' && selectedClaim === undefined && (
                    <div className="min-h-28">
                        <InlineError>No claims are available to review.</InlineError>
                    </div>
                )}
                {selectedClaim !== undefined && (
                    <ClaimCard
                        claim={selectedClaim}
                        corrected={isCorrectedClaim(selectedClaim, loadState)}
                        correctionText={correctionText}
                        disabled={isBusy}
                        editing={editingClaimId === selectedClaim.id}
                        onCancelCorrection={cancelCorrection}
                        onChangeCorrection={(event) => setCorrectionText(event.currentTarget.value)}
                        onCorrect={() => beginCorrection(selectedClaim)}
                        onReject={() => void rejectSelectedClaim()}
                        onSaveCorrection={() => void saveCorrection()}
                    />
                )}
                {claims.length > 0 && selectedClaim !== undefined && (
                    <ClaimNavigation
                        claims={claims}
                        disabled={isBusy}
                        onSelect={handleSelectClaim}
                        selectedClaim={selectedClaim}
                        selectedIndex={selectedIndex}
                    />
                )}
                <div className="mt-2 min-h-5">
                    {inlineError !== undefined && <InlineError>{inlineError}</InlineError>}
                </div>
            </section>
        </SessionPanelShell>
    );
}

function getCurrentClaims(claims: ReadonlyArray<Claim>): ReadonlyArray<Claim> {
    return claims.filter((claim) => claim.supersededByClaimId === null);
}

function isCorrectedClaim(claim: Claim, state: ReviewLoadState): boolean {
    return (
        state.status === 'ready' &&
        state.claims.some((candidate) => candidate.supersededByClaimId === claim.id)
    );
}

function replaceClaim(claims: ReadonlyArray<Claim>, updatedClaim: Claim): ReadonlyArray<Claim> {
    return claims.map((claim) => (claim.id === updatedClaim.id ? updatedClaim : claim));
}

function replaceClaimWithSuccessor(
    claims: ReadonlyArray<Claim>,
    predecessor: Claim,
    successor: Claim,
): ReadonlyArray<Claim> {
    return [
        ...claims.map((claim) =>
            claim.id === predecessor.id
                ? {
                      ...claim,
                      confirmationStatus: 'rejected' as const,
                      supersededByClaimId: successor.id,
                  }
                : claim,
        ),
        successor,
    ];
}
