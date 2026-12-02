import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-creora-purple/30 disabled:pointer-events-none disabled:opacity-55 cursor-pointer active:scale-[0.99]',
  {
    variants: {
      variant: {
        primary:
          'bg-creora-purple text-white shadow-[0_2px_8px_-2px_rgba(128,99,168,0.35)] hover:bg-creora-purple-hover',
        secondary:
          'bg-creora-lilac-light text-creora-purple hover:bg-[#E3D8F0]',
        outline:
          'border border-creora-border bg-white text-creora-text hover:bg-[#F6F3FA] hover:border-creora-lilac/60',
        ghost:
          'text-creora-muted hover:bg-[#F3EFF8] hover:text-creora-text',
        danger:
          'bg-status-danger-bg text-status-danger-text border border-status-danger-border hover:bg-[#F9E1E1]',
      },
      size: {
        sm: 'h-8 px-3 text-xs rounded-lg',
        md: 'h-10 px-4 py-2',
        lg: 'h-11 px-5 text-[15px]',
        icon: 'h-9 w-9 p-0 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
        {children}
      </button>
    )
  }
)
Button.displayName = 'Button'
