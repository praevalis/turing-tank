import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/utils/cn';

const buttonStyles = cva(
    'inline-flex min-h-13 items-center justify-center rounded-md px-7 text-center text-sm font-bold no-underline transition-[filter] duration-150 md:min-h-14 md:text-base',
    {
        variants: {
            variant: {
                primary: 'surface-action text-ink hover:brightness-110',
            },
        },
        defaultVariants: {
            variant: 'primary',
        },
    },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonStyles> {}

export function Button({ className, type = 'button', variant, ...props }: ButtonProps) {
    return <button {...props} className={cn(buttonStyles({ variant }), className)} type={type} />;
}
