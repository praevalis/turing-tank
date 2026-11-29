export function OfferPreview() {
    return (
        <div
            aria-label="Example investment offer and founder counteroffer"
            className="surface-plum-gradient relative rounded-xl px-6 pt-7 pb-9 shadow-plum md:px-12 md:pt-9 md:pb-12"
            role="group"
        >
            <div className="relative flex flex-col gap-1 text-xs font-bold text-ink-plum-light md:flex-row md:items-baseline md:justify-between md:gap-4 md:text-sm">
                <span className="uppercase">Offer on the table</span>
                <span className="font-medium text-ink-plum">Market &amp; growth investor</span>
            </div>
            <div className="relative mt-8 mb-6 md:mt-9 md:flex md:items-baseline md:gap-4">
                <strong className="block font-display text-5xl font-medium tracking-tighter md:text-6xl lg:text-7xl">
                    $250,000
                </strong>
                <span className="mt-1 block text-base text-ink-plum-light md:mt-0 md:text-lg">
                    for 10% equity
                </span>
            </div>
            <div className="relative grid gap-5 py-5 md:grid-cols-2">
                <div>
                    <span className="mb-2 block text-xs font-bold uppercase text-ink-plum">
                        Condition
                    </span>
                    <strong className="text-sm font-semibold md:text-base">
                        Show referral and conversion rates from another cohort
                    </strong>
                </div>
                <div>
                    <span className="mb-2 block text-xs font-bold uppercase text-ink-plum">
                        Why this offer
                    </span>
                    <strong className="text-sm font-semibold md:text-base">
                        Referrals could lower acquisition cost, but repeatability is unproven
                    </strong>
                </div>
            </div>
            <div className="relative mx-2 mt-3 -mb-2 -rotate-2 rounded-md bg-paper-raised px-5 py-4 text-paper-ink shadow-paper md:mx-4 md:px-6">
                <span className="block text-xs font-bold uppercase text-accent-dark">
                    Founder’s counter
                </span>
                <strong className="mt-1 block font-display text-xl font-semibold md:text-2xl">
                    $250,000 for 8% equity
                </strong>
            </div>
        </div>
    );
}
