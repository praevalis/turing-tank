export function RecognitionDots() {
    return (
        <span aria-label="working" className="ml-2 inline-flex gap-1 align-middle" role="status">
            <i
                aria-hidden="true"
                className="size-1 rounded-full bg-accent-light motion-safe:animate-pulse"
            />
            <i
                aria-hidden="true"
                className="size-1 rounded-full bg-accent-light motion-safe:animate-pulse [animation-delay:200ms]"
            />
            <i
                aria-hidden="true"
                className="size-1 rounded-full bg-accent-light motion-safe:animate-pulse [animation-delay:400ms]"
            />
        </span>
    );
}
