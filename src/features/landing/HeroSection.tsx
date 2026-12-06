'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { createSession } from '@/features/session/api';
import { useAuth } from '@/stores/auth-store';

export function HeroSection() {
    const router = useRouter();
    const { state } = useAuth();
    const [isStarting, setIsStarting] = useState(false);
    const [startError, setStartError] = useState(false);

    async function handleStartRehearsal() {
        if (state.status === 'loading' || isStarting) {
            return;
        }
        if (state.status !== 'authenticated') {
            router.push('/sign-in');
            return;
        }

        setIsStarting(true);
        setStartError(false);
        try {
            const session = await createSession();
            router.push(`/sessions/${session.id}`);
        } catch {
            setStartError(true);
            setIsStarting(false);
        }
    }

    return (
        <section
            aria-labelledby="hero-title"
            className="public-page-container grid items-center gap-9 pt-12 pb-8 md:gap-12 md:pt-12 md:pb-12 lg:min-h-160 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-8 lg:py-8"
            id="hero-section"
        >
            <div className="relative z-10 max-w-xl">
                <h1
                    className="max-w-[12ch] font-display text-4xl font-bold tracking-tight md:text-5xl lg:max-w-[10ch] lg:text-6xl"
                    id="hero-title"
                >
                    Face the room before it matters
                </h1>
                <p className="mt-6 max-w-[45ch] text-base text-ink-muted md:text-lg lg:mt-8 lg:max-w-[30ch]">
                    Rehearse with an AI investor panel that tests your pitch and follows your
                    answers.
                </p>
                <div className="mt-7 lg:mt-8">
                    <Button
                        disabled={isStarting || state.status === 'loading'}
                        onClick={handleStartRehearsal}
                        size="lg"
                        variant="primary"
                    >
                        {isStarting ? 'Opening the room' : 'Start a rehearsal'}
                    </Button>
                    {startError && (
                        <p className="mt-3 text-sm text-error-ink" role="alert">
                            We could not open a rehearsal. Try again.
                        </p>
                    )}
                </div>
            </div>
            <div className="surface-stage relative -mx-5 min-h-75 overflow-hidden [clip-path:polygon(3%_0,97%_0,100%_100%,0_100%)] after:pointer-events-none after:absolute after:bottom-0 after:z-30 after:h-11 after:w-full md:mx-0 md:aspect-8/5 md:min-h-0 md:[clip-path:polygon(5%_0,95%_0,100%_100%,0_100%)]">
                <Image
                    alt="Three empty investor chairs behind a desk, facing the founder."
                    className="pointer-events-none absolute bottom-0 left-1/2 z-10 h-[88%] w-auto max-w-none -translate-x-1/2 md:h-auto md:w-full"
                    height={896}
                    priority
                    src="/illustrations/investor-panel-room.png"
                    width={1755}
                />
                <div className="surface-stage-overlay absolute top-6 right-[5%] left-[5%] z-20 rounded-lg px-4 py-3 backdrop-blur-sm md:top-11 md:right-auto md:left-[12%] md:max-w-[76%] md:px-6 md:py-5">
                    <span className="ring-accent mb-1 flex items-center gap-2 text-xs font-bold text-ink-plum-light before:size-2 before:rounded-full before:bg-accent-light before:content-[''] md:mb-2 md:text-sm">
                        The panel asks
                    </span>
                    <strong className="block font-display text-base tracking-tight sm:text-2xl md:text-3xl lg:text-4xl">
                        Why will customers choose you?
                    </strong>
                </div>
            </div>
        </section>
    );
}
