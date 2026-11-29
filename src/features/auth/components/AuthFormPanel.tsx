interface AuthFormPanelProps {
    children: React.ReactNode;
    description: string;
    headingId: string;
    title: string;
}

export function AuthFormPanel({ children, description, headingId, title }: AuthFormPanelProps) {
    return (
        <div className="w-full overflow-hidden rounded-lg bg-surface p-8 shadow-2xl sm:px-7 md:p-12">
            <div className="mb-8 flex items-start gap-6">
                <div className="min-w-0 flex-1">
                    <h2
                        className="font-display text-4xl font-semibold leading-none tracking-tight md:text-5xl"
                        id={headingId}
                    >
                        {title}
                    </h2>
                    <p className="mt-3 text-sm leading-snug text-ink-muted md:text-base">
                        {description}
                    </p>
                </div>
            </div>
            {children}
        </div>
    );
}
