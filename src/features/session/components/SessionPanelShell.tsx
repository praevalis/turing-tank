import type { ReactNode, RefObject } from 'react';

import { cn } from '@/utils/cn';

interface SessionPanelShellProps {
    ariaBusy: boolean;
    ariaLabel: string;
    children: ReactNode;
    compact: boolean;
    fitContent?: boolean;
    footer: ReactNode;
    bodyClassName?: string;
    panelHeight: number | undefined;
    panelRef: RefObject<HTMLElement | null>;
}

export function SessionPanelShell({
    ariaBusy,
    ariaLabel,
    children,
    compact,
    fitContent = false,
    footer,
    bodyClassName,
    panelHeight,
    panelRef,
}: SessionPanelShellProps) {
    return (
        <section
            aria-busy={ariaBusy}
            aria-label={ariaLabel}
            className={cn(
                'absolute top-[min(45dvh,26.25rem)] right-3 bottom-3 left-3 z-20 flex flex-col rounded-xl bg-linear-to-br from-[#463546fa] via-[#302735fc] to-[#20212bfc] shadow-[0_32px_64px_#07080cb3,0_6px_0_#11141ccc,inset_0_1px_#d5c0d066,inset_1px_0_#b59ab426,inset_-1px_0_#b59ab41a] before:pointer-events-none before:absolute before:inset-2 before:rounded-md before:shadow-[inset_0_0_0_1px_#b59ab42b] max-md:top-auto md:right-auto md:left-1/2 md:w-[min(55rem,calc(100%-4rem))] md:-translate-x-1/2',
                fitContent && 'h-fit bottom-auto max-md:bottom-3',
            )}
            ref={panelRef}
            style={{ height: panelHeight === undefined ? undefined : `${panelHeight}px` }}
        >
            <div
                className={cn(
                    'relative min-h-0 flex-1 p-8 pb-4 md:p-12 md:pb-6',
                    compact && 'p-6 pb-3',
                    bodyClassName,
                )}
            >
                {children}
            </div>
            {footer}
        </section>
    );
}
