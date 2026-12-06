import type { RefObject } from 'react';

interface SessionClockProps {
    clockRef: RefObject<HTMLDivElement | null>;
}

export function SessionClock({ clockRef }: SessionClockProps) {
    return (
        <div
            aria-label="10 minutes remaining"
            className="absolute top-3 right-4 z-10 flex min-w-26 items-center justify-center gap-2 rounded-md bg-[linear-gradient(180deg,#161821f2,#24212cf2)] px-3 py-2 shadow-[inset_0_3px_8px_#07080ccc,inset_1px_0_3px_#07080c66,inset_-1px_0_3px_#07080c66,0_1px_#b59ab440] md:top-6 md:right-6 md:min-w-28 md:px-4 md:py-3"
            data-session-clock
            ref={clockRef}
            role="img"
        >
            <svg
                aria-hidden="true"
                className="size-4 text-accent-light"
                fill="none"
                viewBox="0 0 24 24"
            >
                <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.5" />
                <path
                    d="M12 7v5l3 2"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.5"
                />
            </svg>
            <time className="tabular-nums text-accent-light" dateTime="PT10M">
                10:00
            </time>
        </div>
    );
}
