import type { ReactNode } from 'react';

interface BlockErrorProps {
    children: ReactNode;
}

export function BlockError({ children }: BlockErrorProps) {
    return (
        <div
            className="flex items-center gap-3 rounded-md bg-error-surface px-4 py-3 text-sm leading-snug"
            role="alert"
        >
            <span
                aria-hidden="true"
                className="grid size-5 shrink-0 place-items-center rounded-full bg-error-ink text-xs font-bold leading-none text-error-surface"
            >
                !
            </span>
            <p className="min-w-0 flex-1 text-error-ink">{children}</p>
        </div>
    );
}
