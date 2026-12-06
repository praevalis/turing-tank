import type { ComponentProps } from 'react';

import { cn } from '@/utils/cn';

export type TextareaProps = ComponentProps<'textarea'>;

export function Textarea({ className, ...props }: TextareaProps) {
    return (
        <textarea
            {...props}
            className={cn(
                'min-h-24 w-full resize-none rounded-md bg-canvas px-4 py-3 text-base leading-normal text-ink outline-none transition-colors duration-150 placeholder:text-ink-muted hover:bg-surface focus:bg-surface-raised disabled:cursor-wait disabled:opacity-72 aria-invalid:bg-error-surface aria-invalid:focus:bg-error-surface',
                className,
            )}
        />
    );
}
