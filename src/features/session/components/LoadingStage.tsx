import { cn } from '@/utils/cn';

interface LoadingStageProps {
    exiting: boolean;
}

export function LoadingStage({ exiting }: LoadingStageProps) {
    return (
        <div
            aria-label="Loading the Turing Tank rehearsal room"
            className={cn(
                'absolute inset-0 z-30 grid place-items-center bg-canvas transition-opacity duration-500',
                exiting && 'pointer-events-none opacity-0',
            )}
            role="status"
        >
            <div className="relative z-10 grid w-fit place-items-center">
                <div
                    aria-hidden="true"
                    className="absolute size-96 rounded-full bg-[radial-gradient(circle,#785a72aa_0%,#62476055_34%,transparent_72%)] blur-2xl"
                />
                <span className="relative whitespace-nowrap font-display text-4xl tracking-[0.18em] text-ink motion-reduce:animate-none animate-color-pulse md:text-6xl">
                    TURING TANK
                </span>
            </div>
        </div>
    );
}
