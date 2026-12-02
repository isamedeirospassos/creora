import { AlertTriangle, Crown, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Card'
import { cn } from '@/lib/utils'

interface PlanNoticeBannerProps {
  tone?: 'warning' | 'purple' | 'info'
  badge?: string
  title: string
  description: string
  actionLabel?: string
  actionTo?: string
  onAction?: () => void
}

export function PlanNoticeBanner({
  tone = 'warning',
  badge,
  title,
  description,
  actionLabel = 'Ver planos',
  actionTo = '/planos',
  onAction,
}: PlanNoticeBannerProps) {
  const styles =
    tone === 'purple'
      ? 'border-creora-lilac bg-creora-lilac-light/30'
      : tone === 'info'
        ? 'border-status-info-border bg-status-info-bg/50'
        : 'border-status-warning-border bg-status-warning-bg/60'

  const Icon = tone === 'purple' ? Crown : tone === 'info' ? Sparkles : AlertTriangle

  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-2xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between',
        styles
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-creora-purple" />
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs sm:text-sm font-semibold text-creora-text">
              {title}
            </p>
            {badge && <Badge variant="purple">{badge}</Badge>}
          </div>
          <p className="text-xs text-creora-muted">{description}</p>
        </div>
      </div>

      {onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 self-start sm:self-center rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-creora-purple border border-creora-border hover:border-creora-purple/40 transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      ) : (
        <Link
          to={actionTo}
          className="shrink-0 self-start sm:self-center rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-creora-purple border border-creora-border hover:border-creora-purple/40 transition-colors"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  )
}
