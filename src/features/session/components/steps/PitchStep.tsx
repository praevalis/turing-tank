import type { ChangeEvent } from 'react';

import { FileUpload } from '@/components/ui/FileUpload';
import { InlineError } from '@/components/ui/InlineError';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/utils/cn';

import type { Pitch } from '../../types';

interface PitchStepProps {
    compact: boolean;
    deckFile: File | undefined;
    disabled: boolean;
    errorMessage: string | undefined;
    onDeckChange: (file: File | undefined) => void;
    onTextChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
    pitch: Pitch | null;
    value: string;
}

export function PitchStep({
    compact,
    deckFile,
    disabled,
    errorMessage,
    onDeckChange,
    onTextChange,
    pitch,
    value,
}: PitchStepProps) {
    const hasDeck = deckFile !== undefined || pitch?.asset !== undefined;

    return (
        <section aria-labelledby="pitch-step-title">
            <h1
                className={cn(
                    'mb-3 font-display text-3xl leading-9 max-md:hidden',
                    compact && 'mb-6 text-2xl leading-7',
                )}
                id="pitch-step-title"
            >
                What are you building?
            </h1>
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-6">
                <FileUpload
                    accept="application/pdf,.pdf"
                    disabled={disabled}
                    file={deckFile}
                    fileName={pitch?.asset?.originalFilename}
                    label="Pitch deck"
                    labelClassName="max-md:hidden"
                    onChange={onDeckChange}
                >
                    <span
                        className={cn(
                            'grid size-10 shrink-0 place-items-center rounded-md text-accent-light max-md:size-6',
                            hasDeck ? 'bg-accent-light/20' : 'bg-accent-light/10',
                        )}
                    >
                        <svg
                            aria-hidden="true"
                            className="size-6 max-md:size-4"
                            fill="none"
                            viewBox="0 0 24 24"
                        >
                            {hasDeck ? (
                                <>
                                    <path
                                        d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Zm0 0v5h5"
                                        stroke="currentColor"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="1.5"
                                    />
                                    <path
                                        d="m8 15 2.25 2L16 11.5"
                                        stroke="currentColor"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="1.75"
                                    />
                                </>
                            ) : (
                                <path
                                    d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Zm0 0v5h5M8 12h8M8 16h5"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="1.5"
                                />
                            )}
                        </svg>
                    </span>
                </FileUpload>
                <label className="grid gap-2" htmlFor="pitch-text">
                    <span className="text-sm font-semibold text-ink-muted">
                        Short pitch or additional context
                    </span>
                    <Textarea
                        aria-label="Short pitch or additional context"
                        className="h-28 min-h-28 max-md:h-12 max-md:min-h-12"
                        disabled={disabled}
                        id="pitch-text"
                        maxLength={100000}
                        onChange={onTextChange}
                        placeholder="Describe your business…"
                        value={value}
                    />
                </label>
            </div>
            <div className="mt-2 min-h-5">
                {errorMessage !== undefined && <InlineError>{errorMessage}</InlineError>}
            </div>
        </section>
    );
}
