import Link from 'next/link';

interface AuthPageProps {
    alternateHref: string;
    alternateLabel: string;
    children: React.ReactNode;
    description: string;
    heading: string;
    headingId: string;
}

export function AuthPage({
    alternateHref,
    alternateLabel,
    children,
    description,
    heading,
    headingId,
}: AuthPageProps) {
    return (
        <main className="relative isolate overflow-hidden bg-canvas">
            <div className="public-page-container pb-16 pt-12 md:pb-16 lg:pb-28 lg:pt-8">
                <div className="mx-auto max-w-6xl">
                    <div className="grid items-center gap-8 lg:min-h-182 lg:grid-cols-[minmax(0,0.86fr)_minmax(26.25rem,1fr)] lg:gap-32">
                        <div className="w-full max-w-xl self-center justify-self-center">
                            <h1
                                className="font-display text-4xl font-semibold leading-[0.98] tracking-[-0.035em] md:max-w-5xl lg:text-6xl"
                                id={headingId}
                            >
                                {heading}
                            </h1>
                            <p className="mt-5 max-w-none text-base leading-normal text-ink-muted md:mt-7 md:max-w-[30ch] md:text-lg">
                                {description}
                            </p>
                            <Link
                                className="mt-7 inline-flex text-base font-bold text-accent-light transition-colors duration-150 hover:text-ink"
                                href={alternateHref}
                            >
                                {alternateLabel}
                            </Link>
                        </div>
                        <div className="w-full max-w-xl justify-self-center">{children}</div>
                    </div>
                </div>
            </div>
        </main>
    );
}
