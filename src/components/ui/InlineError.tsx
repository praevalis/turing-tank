import type { ComponentProps } from 'react';

import { cn } from '@/utils/cn';

export type InlineErrorProps = ComponentProps<'p'>;

export function InlineError({ className, role = 'alert', ...props }: InlineErrorProps) {
    return (
        <p
            {...props}
            className={cn('text-sm leading-snug text-error-ink', className)}
            role={role}
        />
    );
}
