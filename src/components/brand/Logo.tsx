import { cn } from '@/lib/utils'

interface LogoProps {
  variant?: 'full' | 'symbol'
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export function Logo({ variant = 'full', size = 'md', className }: LogoProps) {
  const iconSizes = {
    sm: 'h-7 w-7 rounded-lg',
    md: 'h-8 w-8 rounded-[10px]',
    lg: 'h-10 w-10 rounded-xl',
  }

  const textSizes = {
    sm: 'text-lg',
    md: 'text-[22px]',
    lg: 'text-[28px]',
  }

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center bg-creora-purple text-creora-bg shadow-xs',
          iconSizes[size]
        )}
        aria-hidden="true"
      >
        <svg viewBox="0 0 64 64" fill="none" className="h-[68%] w-[68%]">
          <path
            d="M39.5 23.2C37.4 20.9 34.4 19.5 31 19.5C24.4 19.5 19 25.1 19 32C19 38.9 24.4 44.5 31 44.5C34.4 44.5 37.4 43.1 39.5 40.8"
            stroke="#FAF8F5"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="44.5" cy="41.5" r="4" fill="#EDE6F5" />
        </svg>
      </div>

      {variant === 'full' && (
        <span
          className={cn(
            'font-heading font-semibold tracking-[-0.03em] text-creora-text leading-none',
            textSizes[size]
          )}
        >
          creora<span className="text-creora-purple">.</span>
        </span>
      )}
    </div>
  )
}
