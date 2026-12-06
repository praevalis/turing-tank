import type { ChangeEvent } from 'react';

import { FormField } from '@/components/ui/FormField';
import { InlineError } from '@/components/ui/InlineError';
import { cn } from '@/utils/cn';

interface TermsStepProps {
    compact: boolean;
    disabled: boolean;
    equity: string;
    errorMessage: string | undefined;
    onEquityChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onTermsChange: (event: ChangeEvent<HTMLInputElement>) => void;
    terms: string;
}

export function TermsStep({
    compact,
    disabled,
    equity,
    errorMessage,
    onEquityChange,
    onTermsChange,
    terms,
}: TermsStepProps) {
    return (
        <section aria-labelledby="terms-step-title">
            <h2
                className={cn(
                    'mb-3 font-display text-3xl leading-9 max-md:hidden',
                    compact && 'mb-6 text-2xl leading-7',
                )}
                id="terms-step-title"
            >
                Any terms in mind?
            </h2>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <FormField
                    disabled={disabled}
                    id="equity-percentage"
                    inputMode="decimal"
                    label="Equity (%) · optional"
                    onChange={onEquityChange}
                    placeholder="10"
                    value={equity}
                />
                <FormField
                    disabled={disabled}
                    id="valuation-terms"
                    label="Other expectations · optional"
                    maxLength={2000}
                    onChange={onTermsChange}
                    placeholder="Valuation or other terms"
                    value={terms}
                />
            </div>
            <div className="mt-2 min-h-5">
                {errorMessage !== undefined && <InlineError>{errorMessage}</InlineError>}
            </div>
        </section>
    );
}
