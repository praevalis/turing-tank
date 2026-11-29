'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { cn } from '@/utils/cn';

interface DropdownProps {
    children: ReactNode;
    contentLabel: string;
    onOpenChange?: (isOpen: boolean) => void;
    openTriggerClassName?: string;
    panelClassName?: string;
    trigger: ReactNode;
    triggerAriaLabel: string;
    triggerClassName?: string;
}

export function Dropdown({
    children,
    contentLabel,
    onOpenChange,
    openTriggerClassName,
    panelClassName,
    trigger,
    triggerAriaLabel,
    triggerClassName,
}: DropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelId = useId();

    const updateOpenState = useCallback(
        (nextIsOpen: boolean) => {
            setIsOpen(nextIsOpen);
            onOpenChange?.(nextIsOpen);
        },
        [onOpenChange],
    );

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        function handlePointerDown(event: PointerEvent) {
            const target = event.target;
            if (target instanceof Node && !containerRef.current?.contains(target)) {
                updateOpenState(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key !== 'Escape') {
                return;
            }

            updateOpenState(false);
            triggerRef.current?.focus();
        }

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, updateOpenState]);

    return (
        <div className="relative" ref={containerRef}>
            <button
                aria-controls={panelId}
                aria-expanded={isOpen}
                aria-haspopup="dialog"
                aria-label={triggerAriaLabel}
                className={cn(triggerClassName, isOpen && openTriggerClassName)}
                data-state={isOpen ? 'open' : 'closed'}
                onClick={() => updateOpenState(!isOpen)}
                ref={triggerRef}
                type="button"
            >
                {trigger}
            </button>
            {isOpen && (
                <div
                    aria-label={contentLabel}
                    className={cn('absolute top-full right-0 z-50 mt-3', panelClassName)}
                    id={panelId}
                    role="dialog"
                >
                    {children}
                </div>
            )}
        </div>
    );
}
