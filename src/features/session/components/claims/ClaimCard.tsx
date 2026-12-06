import Image from 'next/image';
import type { ChangeEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/utils/cn';

import type { Claim } from '../../types';

interface ClaimCardProps {
    claim: Claim;
    corrected: boolean;
    correctionText: string;
    disabled: boolean;
    editing: boolean;
    onCancelCorrection: () => void;
    onChangeCorrection: (event: ChangeEvent<HTMLTextAreaElement>) => void;
    onCorrect: () => void;
    onReject: () => void;
    onSaveCorrection: () => void;
}

export function ClaimCard({
    claim,
    corrected,
    correctionText,
    disabled,
    editing,
    onCancelCorrection,
    onChangeCorrection,
    onCorrect,
    onReject,
    onSaveCorrection,
}: ClaimCardProps) {
    const rejected = claim.confirmationStatus === 'rejected';

    return (
        <article
            className={cn(
                'rounded-lg bg-accent-light-muted px-3 py-2 text-accent-deep shadow-paper',
                rejected && 'opacity-65',
            )}
        >
            {editing ? (
                <Textarea
                    aria-label="Corrected claim"
                    className="h-12 min-h-12 bg-canvas text-ink placeholder:text-ink-muted"
                    disabled={disabled}
                    maxLength={2000}
                    onChange={onChangeCorrection}
                    rows={1}
                    value={correctionText}
                />
            ) : (
                <p className={cn('font-display text-base leading-6', rejected && 'line-through')}>
                    {claim.claimText}
                </p>
            )}
            {editing ? (
                <div className="mt-2 flex items-center justify-center gap-2">
                    <ClaimAction
                        ariaLabel="Save corrected claim"
                        disabled={disabled}
                        icon="claim-check.svg"
                        onClick={onSaveCorrection}
                        tone="success"
                    />
                    <ClaimAction
                        ariaLabel="Cancel correction"
                        disabled={disabled}
                        icon="claim-close.svg"
                        onClick={onCancelCorrection}
                        tone="danger"
                    />
                </div>
            ) : (
                <div className="relative mt-2 flex min-h-7 items-center justify-center gap-2">
                    {!rejected && (
                        <>
                            <ClaimAction
                                ariaLabel="Correct claim"
                                disabled={disabled}
                                icon="claim-edit.svg"
                                onClick={onCorrect}
                                tone="success"
                            />
                            <ClaimAction
                                ariaLabel="Reject claim"
                                disabled={disabled}
                                icon="claim-close.svg"
                                onClick={onReject}
                                tone="danger"
                            />
                        </>
                    )}
                    {(corrected || rejected) && (
                        <small className="absolute right-0 max-w-[calc(50%-3rem)] -translate-y-1/2 text-right text-xs leading-4 text-accent-dark top-1/2">
                            {rejected ? 'Rejected' : 'Corrected version'}
                        </small>
                    )}
                </div>
            )}
        </article>
    );
}

interface ClaimActionProps {
    ariaLabel: string;
    disabled: boolean;
    icon: string;
    onClick: () => void;
    tone: 'danger' | 'success';
}

function ClaimAction({ ariaLabel, disabled, icon, onClick, tone }: ClaimActionProps) {
    return (
        <Button
            aria-label={ariaLabel}
            className={cn(
                'size-7 min-h-7 rounded p-0',
                tone === 'success'
                    ? 'bg-success-surface text-success-ink hover:bg-success-ink/20'
                    : 'bg-danger-surface text-danger-ink hover:bg-danger-ink/20',
            )}
            disabled={disabled}
            onClick={onClick}
            size="sm"
            variant="secondary"
        >
            <Image alt="" height={16} src={`/illustrations/${icon}`} width={16} />
        </Button>
    );
}
