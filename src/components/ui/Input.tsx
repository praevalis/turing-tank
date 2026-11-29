import { cva } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/utils/cn';

const inputStyles = cva(
    'min-h-12 w-full rounded-md bg-canvas px-4 py-3 text-base text-ink outline-none transition-colors duration-150 placeholder:text-ink-muted hover:bg-surface focus:bg-surface-raised disabled:cursor-wait disabled:opacity-72 aria-invalid:bg-error-surface aria-invalid:focus:bg-error-surface',
);

export type InputProps = ComponentProps<'input'>;

export function Input({ className, ...props }: InputProps) {
    return <input {...props} className={cn(inputStyles(), className)} />;
}
