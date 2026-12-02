import type { LucideIcon } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: React.ReactNode
  className?: string
  compact?: boolean
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-creora-border bg-creora-bg/50 text-center',
        compact ? 'px-5 py-8' : 'px-6 py-12',
        className
      )}
    >
      <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
        <Icon className="h-5 w-5 stroke-[1.75]" />
      </div>
      <h4 className="font-heading text-sm font-semibold text-creora-text">
        {title}
      </h4>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-creora-muted">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
