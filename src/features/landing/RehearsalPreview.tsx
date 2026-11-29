import Image from 'next/image';

export function RehearsalPreview() {
    return (
        <div
            aria-label="Example live rehearsal"
            className="overflow-hidden rounded-xl bg-surface shadow-surface"
            role="group"
        >
            <div className="flex items-center justify-between gap-5 bg-surface px-5 py-4 md:px-7 md:py-5">
                <span className="ring-accent-strong flex items-center gap-3 text-sm font-semibold before:size-2 before:rounded-full before:bg-accent-light before:content-[''] md:text-base">
                    Investor Panel
                </span>
                <span className="relative grid size-18 place-items-center md:size-20">
                    <Image
                        alt=""
                        className="absolute inset-0 size-full"
                        height={80}
                        src="/illustrations/stopwatch.svg"
                        width={80}
                    />
                    <strong className="absolute top-[60%] left-1/2 -translate-1/2 text-sm tabular-nums">
                        <span aria-hidden="true">8:42</span>
                        <span className="sr-only">
                            Example timer: eight minutes and forty-two seconds remaining
                        </span>
                    </strong>
                </span>
            </div>
            <div className="surface-plum-glow min-h-64 px-5 py-7 md:min-h-76 md:px-9 md:py-9">
                <div className="flex items-center gap-3 text-xs font-bold text-ink-plum md:text-sm">
                    <Image alt="" height={24} src="/illustrations/voice-bars.svg" width={36} />
                    The panel follows up
                </div>
                <h3 className="mt-6 max-w-[22ch] font-display text-2xl font-medium tracking-tight md:text-3xl lg:text-4xl">
                    What shows referrals will work{' '}
                    <em className="not-italic text-ink-plum">beyond your first customers?</em>
                </h3>
            </div>
            <div className="bg-surface-raised px-5 py-5 text-sm md:flex md:gap-4 md:px-9 md:text-base">
                <span className="shrink-0 font-bold text-ink-plum">You said</span>
                <p className="mt-1 text-ink-soft md:mt-0">
                    “Our early customers will refer people they know.”
                </p>
            </div>
            <div className="m-4 flex items-center justify-between gap-3 rounded-md bg-surface-raised py-2 pr-2 pl-4 text-sm text-ink-muted md:mx-7 md:mt-5 md:mb-6 md:pl-5 md:text-base">
                <span>Answer the panel…</span>
                <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-light"
                >
                    <Image alt="" height={20} src="/illustrations/answer-check.svg" width={20} />
                </span>
            </div>
        </div>
    );
}
