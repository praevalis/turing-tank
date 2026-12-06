import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/utils/cn';

const buttonStyles = cva(
    'inline-flex items-center justify-center rounded-md text-center font-bold no-underline transition-[background-color,color,filter] duration-150',
    {
        variants: {
            size: {
                sm: 'min-h-10 px-4 text-sm',
                md: 'min-h-12 px-6 text-sm',
                lg: 'min-h-13 px-7 text-sm md:min-h-14 md:text-base',
            },
            variant: {
                primary: 'surface-action text-ink hover:brightness-110',
                secondary:
                    'bg-accent-light/10 text-ink-plum-light hover:bg-accent-light/20 hover:text-ink',
                outline:
                    'border border-accent-light bg-transparent text-accent-light hover:bg-accent-light hover:text-canvas',
            },
        },
        defaultVariants: {
            size: 'md',
            variant: 'primary',
        },
    },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonStyles> {}

export function Button({ className, size, type = 'button', variant, ...props }: ButtonProps) {
    return (
        <button {...props} className={cn(buttonStyles({ size, variant }), className)} type={type} />
    );
}
