'use client';

import { useId, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

interface CurrencyPickerProps {
    disabled?: boolean;
    onChange: (currency: string) => void;
    value: string;
}

const fallbackCurrencies = ['AUD', 'CAD', 'EUR', 'GBP', 'INR', 'JPY', 'SGD', 'USD'];

export function CurrencyPicker({ disabled = false, onChange, value }: CurrencyPickerProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [query, setQuery] = useState('');
    const titleId = useId();

    const currencies = useMemo(() => getCurrencies(), []);
    const visibleCurrencies = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();
        return currencies.filter(({ code, name }) => {
            return (
                normalizedQuery.length === 0 ||
                code.toLowerCase().includes(normalizedQuery) ||
                name.toLowerCase().includes(normalizedQuery)
            );
        });
    }, [currencies, query]);

    function openPicker() {
        if (dialogRef.current?.open === true) return;
        setQuery('');
        dialogRef.current?.showModal();
        window.requestAnimationFrame(() => searchRef.current?.focus());
    }

    function closePicker() {
        if (dialogRef.current?.open === true) {
            dialogRef.current.close();
        }
        triggerRef.current?.focus();
    }

    function handleSearch(event: ChangeEvent<HTMLInputElement>) {
        setQuery(event.currentTarget.value);
    }

    return (
        <div className="grid gap-2">
            <span className="text-sm font-semibold text-ink-muted">Currency</span>
            <button
                aria-haspopup="dialog"
                aria-label={`Currency, currently ${value}`}
                className="flex min-h-12 w-full items-center justify-between gap-2 rounded-md bg-canvas px-4 py-3 text-left text-base text-ink transition-colors duration-150 hover:bg-surface focus:bg-surface-raised disabled:cursor-wait disabled:opacity-72"
                disabled={disabled}
                onClick={openPicker}
                ref={triggerRef}
                type="button"
            >
                <span>{value}</span>
                <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24">
                    <path
                        d="m6 9 6 6 6-6"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                    />
                </svg>
            </button>
            <dialog
                aria-labelledby={titleId}
                className="m-auto w-[min(25rem,calc(100%-2rem))] rounded-xl bg-surface-raised p-6 text-ink shadow-2xl backdrop:bg-canvas/60"
                onCancel={closePicker}
                ref={dialogRef}
            >
                <div className="flex items-center justify-between gap-4">
                    <h2 className="font-display text-2xl leading-tight" id={titleId}>
                        Choose currency
                    </h2>
                    <Button
                        aria-label="Close currency selector"
                        onClick={closePicker}
                        size="sm"
                        variant="secondary"
                    >
                        ×
                    </Button>
                </div>
                <Input
                    aria-label="Search currencies"
                    className="mt-5"
                    onChange={handleSearch}
                    placeholder="Search code or name"
                    ref={searchRef}
                    type="search"
                    value={query}
                />
                <div
                    aria-label="Currencies"
                    className="mt-3 grid max-h-60 gap-1 overflow-y-auto"
                    role="listbox"
                >
                    {visibleCurrencies.map(({ code, name }) => (
                        <button
                            aria-selected={code === value}
                            className="flex items-center gap-4 rounded-md px-3 py-3 text-left text-sm transition-colors duration-150 hover:bg-accent-deep aria-selected:bg-accent-deep"
                            key={code}
                            onClick={() => {
                                onChange(code);
                                closePicker();
                            }}
                            role="option"
                            type="button"
                        >
                            <strong className="min-w-8 text-accent-light">{code}</strong>
                            <span>{name}</span>
                        </button>
                    ))}
                </div>
                {visibleCurrencies.length === 0 && (
                    <p className="mt-3 text-sm text-ink-muted">No currencies match your search.</p>
                )}
            </dialog>
        </div>
    );
}

/**
 * Returns the browser's currency catalogue with a small compatibility fallback.
 *
 * @returns Sorted currency codes and display names.
 */
function getCurrencies(): ReadonlyArray<{ code: string; name: string }> {
    const currencyNames = new Intl.DisplayNames(['en'], { type: 'currency' });
    let codes = fallbackCurrencies;
    try {
        codes = [...new Set([...fallbackCurrencies, ...Intl.supportedValuesOf('currency')])];
    } catch {
        // Older browsers still receive the useful common-currency fallback.
    }

    return codes
        .map((code) => ({ code, name: currencyNames.of(code) ?? code }))
        .sort((left, right) => left.code.localeCompare(right.code));
}
