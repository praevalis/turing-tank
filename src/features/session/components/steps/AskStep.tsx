import type { ChangeEvent } from 'react';

import { FormField } from '@/components/ui/FormField';
import { InlineError } from '@/components/ui/InlineError';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/utils/cn';

import { CurrencyPicker } from '../CurrencyPicker';

interface AskStepProps {
    amount: string;
    compact: boolean;
    currency: string;
    disabled: boolean;
    errorMessage: string | undefined;
    onAmountChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onCurrencyChange: (currency: string) => void;
    onUseChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
    use: string;
}

export function AskStep({
    amount,
    compact,
    currency,
    disabled,
    errorMessage,
    onAmountChange,
    onCurrencyChange,
    onUseChange,
    use,
}: AskStepProps) {
    return (
        <section aria-labelledby="ask-step-title">
            <h2
                className={cn(
                    'mb-3 font-display text-3xl leading-9 max-md:hidden',
                    compact && 'mb-6 text-2xl leading-7',
                )}
                id="ask-step-title"
            >
                What are you raising?
            </h2>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1.2fr)]">
                <FormField
                    disabled={disabled}
                    id="amount-sought"
                    inputMode="decimal"
                    label="Amount sought"
                    onChange={onAmountChange}
                    placeholder="250000"
                    value={amount}
                />
                <CurrencyPicker disabled={disabled} onChange={onCurrencyChange} value={currency} />
                <label
                    className="grid gap-2 md:col-span-1 max-md:col-span-2"
                    htmlFor="fundraising-use"
                >
                    <span className="text-sm font-semibold text-ink-muted">Use of funds</span>
                    <Textarea
                        aria-label="Use of funds"
                        className="h-12 min-h-12"
                        disabled={disabled}
                        id="fundraising-use"
                        maxLength={2000}
                        onChange={onUseChange}
                        placeholder="How will you use it?"
                        value={use}
                    />
                </label>
            </div>
            <div className="mt-2 min-h-5">
                {errorMessage !== undefined && <InlineError>{errorMessage}</InlineError>}
            </div>
        </section>
    );
}
