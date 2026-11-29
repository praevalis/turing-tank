import { InlineError } from '@/components/ui/InlineError';

import { Input, type InputProps } from './Input';

export interface FormFieldProps extends Omit<
    InputProps,
    'aria-describedby' | 'aria-invalid' | 'id'
> {
    error?: string;
    id: string;
    label: string;
}

export function FormField({ error, id, label, ...inputProps }: FormFieldProps) {
    const errorId = `${id}-error`;

    return (
        <label className="grid gap-2" htmlFor={id}>
            <span className="text-sm font-semibold text-ink-muted">{label}</span>
            <Input
                {...inputProps}
                aria-describedby={error === undefined ? undefined : errorId}
                aria-invalid={error !== undefined}
                id={id}
            />
            {error !== undefined && <InlineError id={errorId}>{error}</InlineError>}
        </label>
    );
}
