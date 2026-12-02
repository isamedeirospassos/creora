import {
  Bell,
  CalendarClock,
  Check,
  Clock,
  MapPin,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Card'
import { formatTimeRange } from '@/lib/calendar'
import { formatDate } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import {
  type CalendarEvent,
  EVENT_STATUS_LABELS,
  EVENT_STATUS_TONE,
  EVENT_TYPE_LABELS,
  EVENT_TYPE_TONE,
} from '@/types/database'

interface EventCardProps {
  event: CalendarEvent
  compact?: boolean
  showDate?: boolean
  onToggleComplete: (event: CalendarEvent) => void
  onReschedule: (event: CalendarEvent) => void
  onEdit: (event: CalendarEvent) => void
  onDelete: (event: CalendarEvent) => void
}

export function EventCard({
  event,
  compact = false,
  showDate = false,
  onToggleComplete,
  onReschedule,
  onEdit,
  onDelete,
}: EventCardProps) {
  const isCompleted = event.status === 'completed'
  const isCancelled = event.status === 'cancelled'

  return (
    <div
      className={cn(
        'rounded-2xl border border-creora-border bg-white transition-colors hover:border-creora-lilac',
        compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3',
        (isCompleted || isCancelled) && 'bg-creora-bg/60 opacity-85'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={EVENT_TYPE_TONE[event.event_type]}>
              {EVENT_TYPE_LABELS[event.event_type]}
            </Badge>
            <Badge variant={EVENT_STATUS_TONE[event.status]}>
              {EVENT_STATUS_LABELS[event.status]}
            </Badge>
            {event.reminder_minutes !== null && event.status === 'scheduled' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-creora-lilac-light/70 px-2 py-0.5 text-[11px] font-medium text-creora-purple">
                <Bell className="h-3 w-3" />
                {event.reminder_minutes === 0
                  ? 'Na hora'
                  : event.reminder_minutes >= 1440
                    ? '1 dia antes'
                    : event.reminder_minutes >= 60
                      ? `${event.reminder_minutes / 60}h antes`
                      : `${event.reminder_minutes}m antes`}
              </span>
            )}
          </div>

          <h4
            className={cn(
              'font-heading text-sm sm:text-base font-semibold text-creora-text',
              isCompleted && 'line-through text-creora-muted'
            )}
          >
            {event.title}
          </h4>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-creora-muted">
            <span className="inline-flex items-center gap-1 font-medium text-creora-text">
              <Clock className="h-3.5 w-3.5 text-creora-purple" />
              {showDate ? `${formatDate(event.event_date)} • ` : ''}
              {formatTimeRange(event.start_time, event.end_time)}
            </span>

            {event.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-creora-purple" />
                {event.location}
              </span>
            )}
          </div>

          {(event.brands || event.campaigns) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {event.brands && (
                <Link
                  to={`/marcas/${event.brands.id}`}
                  className="font-medium text-creora-purple hover:underline"
                >
                  {event.brands.name}
                </Link>
              )}
              {event.brands && event.campaigns && (
                <span className="text-creora-muted">•</span>
              )}
              {event.campaigns && (
                <Link
                  to={`/campanhas/${event.campaigns.id}`}
                  className="text-creora-muted hover:text-creora-purple hover:underline"
                >
                  {event.campaigns.name}
                </Link>
              )}
            </div>
          )}

          {!compact && event.description && (
            <p className="text-xs leading-relaxed text-creora-muted whitespace-pre-line">
              {event.description}
            </p>
          )}
        </div>
      </div>

      {/* Ações rápidas (amigáveis no desktop e no celular) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-creora-border pt-2.5">
        <button
          type="button"
          onClick={() => onToggleComplete(event)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
            isCompleted
              ? 'bg-creora-bg text-creora-muted hover:text-creora-text'
              : 'bg-status-success-bg text-status-success-text hover:bg-[#DCF0E5]'
          )}
        >
          {isCompleted ? (
            <>
              <RotateCcw className="h-3.5 w-3.5" />
              Reabrir
            </>
          ) : (
            <>
              <Check className="h-3.5 w-3.5" />
              Concluir
            </>
          )}
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onReschedule(event)}
            title="Reagendar compromisso"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-creora-muted hover:bg-creora-bg hover:text-creora-purple cursor-pointer"
          >
            <CalendarClock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reagendar</span>
          </button>
          <button
            type="button"
            onClick={() => onEdit(event)}
            aria-label={`Editar ${event.title}`}
            title="Editar"
            className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-bg hover:text-creora-text cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(event)}
            aria-label={`Excluir ${event.title}`}
            title="Excluir"
            className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
