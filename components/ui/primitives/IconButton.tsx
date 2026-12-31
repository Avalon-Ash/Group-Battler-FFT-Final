import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { buttonVariants, type ButtonSize, type ButtonVariant } from './Button';
import { cn } from './cn';

export interface IconButtonProps extends Omit<ComponentPropsWithoutRef<'button'>, 'aria-label' | 'title'> {
    /** 必填：同時寫進 aria-label 與 title。 */
    label: string;
    /** 外面包了 Tooltip：不再寫 title，免得瀏覽器自己的提示疊上來。 */
    hasTooltip?: boolean;
    variant?: ButtonVariant;
    size?: ButtonSize;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
    { label, hasTooltip = false, variant, size, className, type = 'button', children, ...rest },
    ref,
) {
    return (
        <button
            ref={ref}
            type={type}
            aria-label={label}
            title={hasTooltip ? undefined : label}
            className={cn(buttonVariants({ variant, size, square: true }), className)}
            {...rest}
        >
            {children}
        </button>
    );
});
