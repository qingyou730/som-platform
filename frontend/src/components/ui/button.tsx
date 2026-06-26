import * as React from 'react';
import { cn } from '../../lib/utils';

type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'default' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variants: Record<ButtonVariant, string> = {
  default: 'bg-[#17191d] text-white shadow-none hover:bg-[#2d3139]',
  secondary: 'bg-[#f1f2f4] text-[#2d3139] hover:bg-[#e2e4e8]',
  outline: 'border border-[#e2e4e8] bg-white text-[#2d3139] shadow-none hover:border-[#c6cad2] hover:bg-[#f7f8fa]',
  ghost: 'text-[#5a6272] hover:bg-[#f1f2f4] hover:text-[#2d3139]',
  destructive: 'bg-[#ed1912] text-white shadow-none hover:bg-[#be140e]',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 rounded-[12px] px-3 text-[12px]',
  default: 'h-9 rounded-[12px] px-4 text-[13px]',
  lg: 'h-10 rounded-[12px] px-5 text-[13px]',
  icon: 'h-9 w-9 rounded-[12px] p-0',
};

export const ShadcnButton = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium leading-5 tracking-[-0.26px] transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5837fb]/10 disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  )
);

ShadcnButton.displayName = 'ShadcnButton';
