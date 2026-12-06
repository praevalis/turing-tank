'use client';

import { useId, useRef } from 'react';
import type { ChangeEvent, ReactNode } from 'react';

import { cn } from '@/utils/cn';

interface FileUploadProps {
    accept?: string;
    children: ReactNode;
    className?: string;
    disabled?: boolean;
    file?: File;
    fileName?: string;
    label: string;
    labelClassName?: string;
    onChange: (file: File | undefined) => void;
}

export function FileUpload({
    accept,
    children,
    className,
    disabled = false,
    file,
    fileName,
    label,
    labelClassName,
    onChange,
}: FileUploadProps) {
    const inputId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const selectedFileName = file?.name ?? fileName;
    const buttonLabel =
        selectedFileName === undefined
            ? `Choose ${label.toLowerCase()}`
            : `${selectedFileName}. Replace ${label.toLowerCase()}`;

    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const nextFile = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        onChange(nextFile);
    }

    return (
        <div className={cn('grid gap-2', className)}>
            <span className={cn('text-sm font-semibold text-ink-muted', labelClassName)}>
                {label}
            </span>
            <button
                aria-controls={inputId}
                aria-label={buttonLabel}
                className="group flex min-h-28 items-center justify-center gap-3 rounded-md bg-surface-raised px-4 py-3 text-center text-ink transition-colors duration-150 hover:bg-accent-night disabled:cursor-wait disabled:opacity-72 max-md:min-h-11 max-md:justify-start max-md:px-3 max-md:py-2"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                type="button"
            >
                {children}
                <strong className="min-w-0 truncate text-sm font-semibold">
                    {selectedFileName ?? 'Choose a PDF'}
                </strong>
            </button>
            <input
                accept={accept}
                className="sr-only"
                disabled={disabled}
                id={inputId}
                onChange={handleChange}
                ref={inputRef}
                type="file"
            />
        </div>
    );
}
