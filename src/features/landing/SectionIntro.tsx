import type { ReactNode } from 'react';

interface SectionIntroProps {
    children: ReactNode;
    id: string;
    title: string;
}

export function SectionIntro({ children, id, title }: SectionIntroProps) {
    return (
        <div>
            <h2
                className="font-display text-3xl font-bold tracking-tight md:text-4xl lg:text-5xl"
                id={id}
            >
                {title}
            </h2>
            <div className="mt-4 max-w-[36ch] space-y-4 text-base text-ink-muted md:text-lg lg:mt-5">
                {children}
            </div>
        </div>
    );
}
