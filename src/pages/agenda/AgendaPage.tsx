import {
  AlertCircle,
  Bell,
  Calendar as CalendarIcon,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ListTodo,
  Pencil,
  Plus,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import * as React from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EventCard } from '@/components/agenda/EventCard'
import { EventFormModal } from '@/components/agenda/EventFormModal'
import { RescheduleModal } from '@/components/agenda/RescheduleModal'
import { TaskFormModal } from '@/components/agenda/TaskFormModal'
import { PlanNoticeBanner } from '@/components/subscription/PlanNoticeBanner'
import { Button } from '@/components/ui/Button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useSubscription } from '@/contexts/SubscriptionContext'
import {
  addDaysISO,
  addMonthsISO,
  formatDayFullTitle,
  formatMonthYearTitle,
  formatTimeRange,
  formatWeekRangeTitle,
  getMonthGrid,
  getWeekDays,
} from '@/lib/calendar'
import { diffDaysFromToday, formatDate, getSaoPauloTodayISO } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import {
  deleteCalendarEvent,
  deleteTask,
  listCalendarEvents,
  listTasks,
  updateCalendarEventStatus,
  updateTaskStatus,
} from '@/services/agendaService'
import { listBrands } from '@/services/brandService'
import {
  type Brand,
  type CalendarEvent,
  type CalendarEventStatus,
  type CalendarEventType,
  EVENT_STATUS_LABELS,
  EVENT_TYPE_LABELS,
  EVENT_TYPE_TONE,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_TONE,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONE,
  type TaskItem,
  type TaskStatus,
} from '@/types/database'

type AgendaTab = 'calendario' | 'tarefas'
type CalendarViewMode = 'month' | 'week' | 'day'

const WEEKDAY_HEADERS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const EVENT_TYPE_KEYS = Object.keys(EVENT_TYPE_LABELS) as CalendarEventType[]
const EVENT_STATUS_KEYS = Object.keys(EVENT_STATUS_LABELS) as CalendarEventStatus[]

export function AgendaPage() {
  const { user } = useAuth()
  const { canUse, effectivePlanName } = useSubscription()
  const hasFullAgenda = canUse('agenda_full')
  const [searchParams, setSearchParams] = useSearchParams()

  const initialTab: AgendaTab =
    searchParams.get('tab') === 'tarefas' ? 'tarefas' : 'calendario'
  const [activeTab, setActiveTab] = React.useState<AgendaTab>(initialTab)
  const [viewMode, setViewMode] = React.useState<CalendarViewMode>('month')

  const todayISO = getSaoPauloTodayISO()
  const [anchorDate, setAnchorDate] = React.useState<string>(todayISO)
  const [selectedDay, setSelectedDay] = React.useState<string>(todayISO)

  const [events, setEvents] = React.useState<CalendarEvent[]>([])
  const [tasks, setTasks] = React.useState<TaskItem[]>([])
  const [brands, setBrands] = React.useState<Brand[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  // Filtros
  const [searchTerm, setSearchTerm] = React.useState('')
  const [brandFilter, setBrandFilter] = React.useState('all')
  const [typeFilter, setTypeFilter] = React.useState('all')
  const [eventStatusFilter, setEventStatusFilter] = React.useState('all')
  const [taskStatusFilter, setTaskStatusFilter] = React.useState<'all' | 'open' | TaskStatus>('open')

  // Modais de Evento
  const [eventFormOpen, setEventFormOpen] = React.useState(false)
  const [editingEvent, setEditingEvent] = React.useState<CalendarEvent | null>(null)
  const [newEventDefaultDate, setNewEventDefaultDate] = React.useState<string>(todayISO)
  const [rescheduleEvent, setRescheduleEvent] = React.useState<CalendarEvent | null>(null)
  const [deletingEvent, setDeletingEvent] = React.useState<CalendarEvent | null>(null)
  const [isDeletingEvent, setIsDeletingEvent] = React.useState(false)

  // Modais de Tarefa
  const [taskFormOpen, setTaskFormOpen] = React.useState(false)
  const [editingTask, setEditingTask] = React.useState<TaskItem | null>(null)
  const [deletingTask, setDeletingTask] = React.useState<TaskItem | null>(null)
  const [isDeletingTask, setIsDeletingTask] = React.useState(false)

  const loadAll = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [evData, taskData, brandData] = await Promise.all([
        listCalendarEvents(),
        listTasks(),
        listBrands(),
      ])
      setEvents(evData)
      setTasks(taskData)
      setBrands(brandData)
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erro ao carregar agenda e tarefas.'
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  React.useEffect(() => {
    const tabParam = searchParams.get('tab')
    if (tabParam === 'tarefas') {
      setActiveTab('tarefas')
    } else if (tabParam === 'calendario') {
      setActiveTab('calendario')
    }
  }, [searchParams])

  const switchTab = (tab: AgendaTab) => {
    setActiveTab(tab)
    if (tab === 'tarefas') {
      setSearchParams({ tab: 'tarefas' }, { replace: true })
    } else {
      searchParams.delete('tab')
      setSearchParams(searchParams, { replace: true })
    }
  }

  // Filtragem de eventos
  const filteredEvents = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return events.filter((ev) => {
      if (brandFilter !== 'all' && ev.brand_id !== brandFilter) return false
      if (typeFilter !== 'all' && ev.event_type !== typeFilter) return false
      if (eventStatusFilter !== 'all' && ev.status !== eventStatusFilter) return false
      if (q) {
        const hay = `${ev.title} ${ev.brands?.name ?? ''} ${ev.campaigns?.name ?? ''} ${ev.location ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [events, brandFilter, typeFilter, eventStatusFilter, searchTerm])

  const eventsByDate = React.useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const ev of filteredEvents) {
      const list = map.get(ev.event_date) ?? []
      list.push(ev)
      map.set(ev.event_date, list)
    }
    return map
  }, [filteredEvents])

  // Filtragem de tarefas
  const filteredTasks = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return tasks.filter((t) => {
      if (brandFilter !== 'all' && t.brand_id !== brandFilter) return false
      if (taskStatusFilter === 'open' && t.status === 'completed') return false
      if (
        taskStatusFilter !== 'all' &&
        taskStatusFilter !== 'open' &&
        t.status !== taskStatusFilter
      ) {
        return false
      }
      if (q) {
        const hay = `${t.title} ${t.description ?? ''} ${t.brands?.name ?? ''} ${t.campaigns?.name ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [tasks, brandFilter, taskStatusFilter, searchTerm])

  // Lembretes ativos (eventos próximos com lembrete + gravações próximas + tarefas vencendo/atrasadas)
  const activeReminders = React.useMemo(() => {
    const upcomingEventReminders = events
      .filter((ev) => {
        if (ev.status !== 'scheduled') return false
        const diff = diffDaysFromToday(ev.event_date)
        return diff !== null && diff >= 0 && diff <= 2 && (ev.reminder_minutes !== null || ev.event_type === 'recording')
      })
      .map((ev) => {
        const diff = diffDaysFromToday(ev.event_date) ?? 0
        return {
          id: `ev-${ev.id}`,
          kind: 'event' as const,
          title: ev.title,
          whenLabel:
            diff === 0
              ? `Hoje${ev.start_time ? ` às ${ev.start_time.slice(0, 5)}` : ''}`
              : diff === 1
                ? `Amanhã${ev.start_time ? ` às ${ev.start_time.slice(0, 5)}` : ''}`
                : `${formatDate(ev.event_date)}`,
          sublabel: ev.brands?.name
            ? `${EVENT_TYPE_LABELS[ev.event_type]} • ${ev.brands.name}`
            : EVENT_TYPE_LABELS[ev.event_type],
          urgent: diff === 0,
          date: ev.event_date,
        }
      })

    const taskReminders = tasks
      .filter((t) => {
        if (t.status === 'completed' || !t.due_date) return false
        const diff = diffDaysFromToday(t.due_date)
        return diff !== null && diff <= 2
      })
      .map((t) => {
        const diff = diffDaysFromToday(t.due_date) ?? 0
        return {
          id: `tk-${t.id}`,
          kind: 'task' as const,
          title: t.title,
          whenLabel:
            diff < 0
              ? `Atrasada (${formatDate(t.due_date)})`
              : diff === 0
                ? 'Vence hoje'
                : diff === 1
                  ? 'Vence amanhã'
                  : `Vence em ${diff} dias`,
          sublabel: t.brands?.name ? `Tarefa • ${t.brands.name}` : 'Tarefa pendente',
          urgent: diff <= 0,
          date: t.due_date!,
        }
      })

    return [...upcomingEventReminders, ...taskReminders].slice(0, 6)
  }, [events, tasks])

  // Navegação do calendário
  const navigatePeriod = (direction: -1 | 1) => {
    if (viewMode === 'month') {
      const next = addMonthsISO(anchorDate, direction)
      setAnchorDate(next)
      setSelectedDay(next.slice(0, 8) + '01')
    } else if (viewMode === 'week') {
      const next = addDaysISO(anchorDate, direction * 7)
      setAnchorDate(next)
      setSelectedDay(next)
    } else {
      const next = addDaysISO(anchorDate, direction)
      setAnchorDate(next)
      setSelectedDay(next)
    }
  }

  const goToday = () => {
    setAnchorDate(todayISO)
    setSelectedDay(todayISO)
  }

  const openNewEventModal = (date?: string) => {
    setEditingEvent(null)
    setNewEventDefaultDate(date ?? selectedDay ?? todayISO)
    setEventFormOpen(true)
  }

  const handleToggleEventComplete = async (ev: CalendarEvent) => {
    if (!user) return
    const nextStatus: CalendarEventStatus =
      ev.status === 'completed' ? 'scheduled' : 'completed'
    setEvents((prev) =>
      prev.map((item) => (item.id === ev.id ? { ...item, status: nextStatus } : item))
    )
    try {
      await updateCalendarEventStatus(user.id, ev.id, nextStatus)
      toast.success(
        nextStatus === 'completed'
          ? 'Compromisso marcado como concluído!'
          : 'Compromisso reaberto.'
      )
    } catch (err) {
      setEvents((prev) =>
        prev.map((item) => (item.id === ev.id ? { ...item, status: ev.status } : item))
      )
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar evento.')
    }
  }

  const handleConfirmDeleteEvent = async () => {
    if (!user || !deletingEvent) return
    setIsDeletingEvent(true)
    try {
      await deleteCalendarEvent(user.id, deletingEvent.id)
      setEvents((prev) => prev.filter((e) => e.id !== deletingEvent.id))
      toast.success('Compromisso excluído da agenda.')
      setDeletingEvent(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir compromisso.')
    } finally {
      setIsDeletingEvent(false)
    }
  }

  const handleToggleTaskComplete = async (task: TaskItem) => {
    if (!user) return
    const nextStatus: TaskStatus =
      task.status === 'completed' ? 'pending' : 'completed'
    setTasks((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item))
    )
    try {
      await updateTaskStatus(user.id, task.id, nextStatus)
      toast.success(
        nextStatus === 'completed' ? 'Tarefa concluída!' : 'Tarefa reaberta.'
      )
    } catch (err) {
      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? { ...item, status: task.status } : item))
      )
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar tarefa.')
    }
  }

  const handleConfirmDeleteTask = async () => {
    if (!user || !deletingTask) return
    setIsDeletingTask(true)
    try {
      await deleteTask(user.id, deletingTask.id)
      setTasks((prev) => prev.filter((t) => t.id !== deletingTask.id))
      toast.success('Tarefa excluída.')
      setDeletingTask(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir tarefa.')
    } finally {
      setIsDeletingTask(false)
    }
  }

  const monthCells = React.useMemo(() => getMonthGrid(anchorDate), [anchorDate])
  const weekDays = React.useMemo(() => getWeekDays(anchorDate), [anchorDate])

  const selectedDayEvents = eventsByDate.get(selectedDay) ?? []
  const anchorDayEvents = eventsByDate.get(anchorDate) ?? []

  const scheduledCount = events.filter((e) => e.status === 'scheduled').length
  const scheduledRecordingsCount = events.filter(
    (e) => e.status === 'scheduled' && e.event_type === 'recording'
  ).length
  const openTasksCount = tasks.filter((t) => t.status !== 'completed').length

  const periodTitle =
    viewMode === 'month'
      ? formatMonthYearTitle(anchorDate)
      : viewMode === 'week'
        ? formatWeekRangeTitle(anchorDate)
        : formatDayFullTitle(anchorDate)

  return (
    <div className="space-y-6">
      {/* Topo da página + Ações */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-xl font-semibold text-creora-text">
            Agenda, gravações e tarefas
          </h2>
          <p className="text-xs sm:text-sm text-creora-muted">
            Organize sua rotina de produção UGC no fuso horário de Brasília (America/Sao_Paulo).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingTask(null)
              setTaskFormOpen(true)
            }}
          >
            <ListTodo className="h-4 w-4" />
            Nova tarefa
          </Button>
          <Button size="sm" onClick={() => openNewEventModal()}>
            <Plus className="h-4 w-4" />
            Novo compromisso
          </Button>
        </div>
      </div>

      {!hasFullAgenda && (
        <PlanNoticeBanner
          tone="info"
          badge={effectivePlanName}
          title="Você está utilizando a agenda básica do plano Free"
          description="No plano Creator você libera a agenda completa de produção, e no Creator Pro recebe notificações e lembretes avançados."
          actionLabel="Ver planos"
          actionTo="/meu-plano?upgrade=creator"
        />
      )}

      {/* Resumo rápido */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-creora-muted">Compromissos agendados</p>
              <p className="mt-0.5 font-heading text-xl font-semibold text-creora-text">
                {scheduledCount}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-creora-lilac-light text-creora-purple">
              <CalendarDays className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-creora-muted">Gravações pendentes</p>
              <p className="mt-0.5 font-heading text-xl font-semibold text-creora-text">
                {scheduledRecordingsCount}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-info-bg text-status-info-text">
              <Video className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-creora-muted">Tarefas em aberto</p>
              <p className="mt-0.5 font-heading text-xl font-semibold text-creora-text">
                {openTasksCount}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-status-warning-bg text-status-warning-text">
              <ListTodo className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Lembretes ativos */}
      {activeReminders.length > 0 && (
        <Card className="border-creora-lilac/60">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-creora-purple" />
              <CardTitle className="text-sm sm:text-base">
                Lembretes próximos
              </CardTitle>
            </div>
            <Badge variant="purple">{activeReminders.length}</Badge>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {activeReminders.map((rem) => (
                <button
                  key={rem.id}
                  type="button"
                  onClick={() => {
                    if (rem.kind === 'event') {
                      switchTab('calendario')
                      setViewMode('day')
                      setAnchorDate(rem.date)
                      setSelectedDay(rem.date)
                    } else {
                      switchTab('tarefas')
                    }
                  }}
                  className={cn(
                    'flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors cursor-pointer',
                    rem.urgent
                      ? 'border-status-warning-border bg-status-warning-bg/50 hover:bg-status-warning-bg'
                      : 'border-creora-border bg-creora-bg/60 hover:bg-creora-lilac-light/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-creora-purple">
                      {rem.whenLabel}
                    </span>
                    <span className="text-[10px] text-creora-muted">
                      {rem.kind === 'event' ? 'Agenda' : 'Tarefa'}
                    </span>
                  </div>
                  <p className="truncate text-xs font-semibold text-creora-text">
                    {rem.title}
                  </p>
                  <p className="truncate text-[11px] text-creora-muted">
                    {rem.sublabel}
                  </p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Abas principais: Calendário | Tarefas & Lembretes + Filtros */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* Switch Calendário vs Tarefas */}
            <div className="inline-flex rounded-xl border border-creora-border bg-creora-bg p-1">
              <button
                type="button"
                onClick={() => switchTab('calendario')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'calendario'
                    ? 'bg-white text-creora-purple shadow-xs font-semibold'
                    : 'text-creora-muted hover:text-creora-text'
                )}
              >
                <CalendarIcon className="h-3.5 w-3.5" />
                Agenda ({events.length})
              </button>
              <button
                type="button"
                onClick={() => switchTab('tarefas')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'tarefas'
                    ? 'bg-white text-creora-purple shadow-xs font-semibold'
                    : 'text-creora-muted hover:text-creora-text'
                )}
              >
                <ListTodo className="h-3.5 w-3.5" />
                Tarefas ({openTasksCount})
              </button>
            </div>

            {/* Seletor Mensal / Semanal / Diária */}
            {activeTab === 'calendario' && (
              <div className="inline-flex rounded-xl border border-creora-border bg-white p-0.5 self-start sm:self-auto">
                {(
                  [
                    ['month', 'Mensal'],
                    ['week', 'Semanal'],
                    ['day', 'Diária'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setViewMode(mode)
                      if (mode === 'day') {
                        setAnchorDate(selectedDay)
                      }
                    }}
                    aria-pressed={viewMode === mode}
                    className={cn(
                      'rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      viewMode === mode
                        ? 'bg-creora-purple text-white'
                        : 'text-creora-muted hover:text-creora-text'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Barra de Filtros */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-creora-muted" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  activeTab === 'calendario'
                    ? 'Buscar evento, marca ou local...'
                    : 'Buscar tarefa ou marca...'
                }
                className="h-10 w-full rounded-xl border border-creora-border bg-creora-bg/60 pl-10 pr-8 text-sm placeholder:text-creora-muted focus:border-creora-purple focus:bg-white focus:outline-none focus:ring-2 focus:ring-creora-purple/20"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Limpar busca"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-creora-muted hover:text-creora-text cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Select
              aria-label="Filtrar por marca"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              options={[
                { value: 'all', label: 'Todas as marcas' },
                ...brands.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />

            {activeTab === 'calendario' ? (
              <>
                <Select
                  aria-label="Filtrar por tipo de atividade"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'Todos os tipos' },
                    ...EVENT_TYPE_KEYS.map((k) => ({
                      value: k,
                      label: EVENT_TYPE_LABELS[k],
                    })),
                  ]}
                />

                <Select
                  aria-label="Filtrar por status do evento"
                  value={eventStatusFilter}
                  onChange={(e) => setEventStatusFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'Todos os status' },
                    ...EVENT_STATUS_KEYS.map((k) => ({
                      value: k,
                      label: EVENT_STATUS_LABELS[k],
                    })),
                  ]}
                />
              </>
            ) : (
              <Select
                aria-label="Filtrar por status da tarefa"
                value={taskStatusFilter}
                onChange={(e) =>
                  setTaskStatusFilter(e.target.value as 'all' | 'open' | TaskStatus)
                }
                options={[
                  { value: 'open', label: 'Em aberto (pendentes e em andamento)' },
                  { value: 'pending', label: 'Somente pendentes' },
                  { value: 'in_progress', label: 'Em andamento' },
                  { value: 'completed', label: 'Concluídas' },
                  { value: 'all', label: 'Todas as tarefas' },
                ]}
              />
            )}
          </div>
        </CardContent>
      </Card>

      {/* Conteúdo Principal */}
      {isLoading ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
          <Spinner className="h-6 w-6" />
          <p className="text-sm text-creora-muted">Carregando sua agenda...</p>
        </div>
      ) : errorMessage ? (
        <Card>
          <CardContent className="p-6 text-center space-y-3">
            <AlertCircle className="mx-auto h-6 w-6 text-status-danger-text" />
            <p className="text-sm font-medium text-creora-text">{errorMessage}</p>
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : activeTab === 'calendario' ? (
        <div className="space-y-5">
          {/* Controles de navegação do período */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-creora-border bg-white px-4 py-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => navigatePeriod(-1)}
                aria-label="Período anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={goToday}
              >
                Hoje
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => navigatePeriod(1)}
                aria-label="Próximo período"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <h3 className="font-heading text-base sm:text-lg font-semibold text-creora-text">
              {periodTitle}
            </h3>
          </div>

          {/* VISUALIZAÇÃO MENSAL */}
          {viewMode === 'month' && (
            <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
              <Card>
                <CardContent className="p-3 sm:p-5">
                  <div className="grid grid-cols-7 gap-1 pb-2 text-center">
                    {WEEKDAY_HEADERS.map((w) => (
                      <span
                        key={w}
                        className="text-[11px] font-semibold uppercase tracking-wider text-creora-muted"
                      >
                        {w}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                    {monthCells.map((cell) => {
                      const dayEvents = eventsByDate.get(cell.iso) ?? []
                      const isToday = cell.iso === todayISO
                      const isSelected = cell.iso === selectedDay

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => setSelectedDay(cell.iso)}
                          className={cn(
                            'group flex min-h-[60px] sm:min-h-[92px] flex-col rounded-xl border p-1.5 sm:p-2 text-left transition-all cursor-pointer',
                            cell.isCurrentMonth
                              ? 'bg-white'
                              : 'bg-creora-bg/55 text-creora-muted/65',
                            isSelected
                              ? 'border-creora-purple ring-2 ring-creora-purple/20'
                              : 'border-creora-border hover:border-creora-lilac'
                          )}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span
                              className={cn(
                                'inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs font-semibold',
                                isToday
                                  ? 'bg-creora-purple text-white'
                                  : isSelected
                                    ? 'bg-creora-lilac-light text-creora-purple'
                                    : 'text-creora-text'
                              )}
                            >
                              {cell.dayNum}
                            </span>

                            {dayEvents.length > 0 && (
                              <span className="text-[10px] font-semibold text-creora-purple sm:hidden">
                                {dayEvents.length}
                              </span>
                            )}
                          </div>

                          {/* Desktop: pills dos eventos; Mobile: pontinhos */}
                          <div className="mt-1.5 hidden w-full space-y-1 sm:block">
                            {dayEvents.slice(0, 2).map((ev) => (
                              <div
                                key={ev.id}
                                className={cn(
                                  'truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium',
                                  ev.status === 'completed'
                                    ? 'bg-status-success-bg text-status-success-text line-through'
                                    : ev.status === 'cancelled'
                                      ? 'bg-creora-bg text-creora-muted line-through'
                                      : ev.event_type === 'recording'
                                        ? 'bg-creora-lilac-light text-creora-purple'
                                        : ev.event_type === 'delivery'
                                          ? 'bg-status-danger-bg text-status-danger-text'
                                          : 'bg-status-info-bg text-status-info-text'
                                )}
                              >
                                {ev.start_time ? `${ev.start_time.slice(0, 5)} ` : ''}
                                {ev.title}
                              </div>
                            ))}
                            {dayEvents.length > 2 && (
                              <p className="px-1 text-[10px] font-medium text-creora-muted">
                                +{dayEvents.length - 2} mais
                              </p>
                            )}
                          </div>

                          {dayEvents.length > 0 && (
                            <div className="mt-auto flex flex-wrap gap-0.5 pt-1 sm:hidden">
                              {dayEvents.slice(0, 4).map((ev) => (
                                <span
                                  key={ev.id}
                                  className="h-1.5 w-1.5 rounded-full bg-creora-purple"
                                />
                              ))}
                            </div>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Painel do dia selecionado */}
              <Card className="flex flex-col">
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base">
                      {formatDayFullTitle(selectedDay)}
                    </CardTitle>
                    <CardDescription>
                      {selectedDayEvents.length === 0
                        ? 'Dia livre até o momento'
                        : `${selectedDayEvents.length} ${
                            selectedDayEvents.length === 1
                              ? 'compromisso neste dia'
                              : 'compromissos neste dia'
                          }`}
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openNewEventModal(selectedDay)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agendar
                  </Button>
                </CardHeader>

                <CardContent className="space-y-3">
                  {selectedDayEvents.length === 0 ? (
                    <EmptyState
                      compact
                      icon={CalendarDays}
                      title="Nenhum compromisso neste dia"
                      description="Clique em Agendar para registrar uma gravação, edição ou reunião nesta data."
                      action={
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openNewEventModal(selectedDay)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Agendar neste dia
                        </Button>
                      }
                    />
                  ) : (
                    selectedDayEvents.map((ev) => (
                      <EventCard
                        key={ev.id}
                        compact
                        event={ev}
                        onToggleComplete={(item) => void handleToggleEventComplete(item)}
                        onReschedule={setRescheduleEvent}
                        onEdit={(item) => {
                          setEditingEvent(item)
                          setEventFormOpen(true)
                        }}
                        onDelete={setDeletingEvent}
                      />
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* VISUALIZAÇÃO SEMANAL */}
          {viewMode === 'week' && (
            <div className="grid gap-3 md:grid-cols-7">
              {weekDays.map((day) => {
                const dayEvents = eventsByDate.get(day.iso) ?? []
                const isToday = day.iso === todayISO

                return (
                  <Card
                    key={day.iso}
                    className={cn(
                      'flex flex-col',
                      isToday && 'border-creora-purple/60 ring-1 ring-creora-purple/20'
                    )}
                  >
                    <div className="flex items-center justify-between border-b border-creora-border px-3.5 py-2.5">
                      <div>
                        <p className="text-[11px] font-medium text-creora-muted">
                          {day.weekdayShort}
                        </p>
                        <p
                          className={cn(
                            'font-heading text-base font-semibold',
                            isToday ? 'text-creora-purple' : 'text-creora-text'
                          )}
                        >
                          {day.dayNum}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewEventModal(day.iso)}
                        aria-label={`Agendar em ${formatDate(day.iso)}`}
                        className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-lilac-light hover:text-creora-purple cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex-1 space-y-2 p-2.5">
                      {dayEvents.length === 0 ? (
                        <p className="py-4 text-center text-[11px] text-creora-muted">
                          Livre
                        </p>
                      ) : (
                        dayEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="rounded-xl border border-creora-border bg-creora-bg/60 p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <Badge variant={EVENT_TYPE_TONE[ev.event_type]}>
                                {EVENT_TYPE_LABELS[ev.event_type]}
                              </Badge>
                            </div>
                            <p
                              className={cn(
                                'text-xs font-semibold text-creora-text leading-snug',
                                ev.status === 'completed' && 'line-through text-creora-muted'
                              )}
                            >
                              {ev.title}
                            </p>
                            <p className="text-[11px] text-creora-muted">
                              {formatTimeRange(ev.start_time, ev.end_time)}
                            </p>
                            {ev.brands && (
                              <p className="truncate text-[11px] font-medium text-creora-purple">
                                {ev.brands.name}
                              </p>
                            )}
                            <div className="flex items-center justify-between pt-1 border-t border-creora-border/70">
                              <button
                                type="button"
                                onClick={() => void handleToggleEventComplete(ev)}
                                className="text-[11px] font-medium text-creora-purple hover:underline cursor-pointer"
                              >
                                {ev.status === 'completed' ? 'Reabrir' : 'Concluir'}
                              </button>
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => setRescheduleEvent(ev)}
                                  title="Reagendar"
                                  aria-label={`Reagendar ${ev.title}`}
                                  className="rounded p-1 text-creora-muted hover:text-creora-purple cursor-pointer"
                                >
                                  <CalendarClock className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingEvent(ev)
                                    setEventFormOpen(true)
                                  }}
                                  title="Editar detalhes"
                                  aria-label={`Editar ${ev.title}`}
                                  className="rounded p-1 text-creora-muted hover:text-creora-text cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingEvent(ev)}
                                  title="Excluir"
                                  aria-label={`Excluir ${ev.title}`}
                                  className="rounded p-1 text-creora-muted hover:text-status-danger-text cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                )
              })}
            </div>
          )}

          {/* VISUALIZAÇÃO DIÁRIA */}
          {viewMode === 'day' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-4">
                <div>
                  <CardTitle>{formatDayFullTitle(anchorDate)}</CardTitle>
                  <CardDescription>
                    {anchorDayEvents.length === 0
                      ? 'Nenhum compromisso marcado para esta data'
                      : `${anchorDayEvents.length} ${
                          anchorDayEvents.length === 1
                            ? 'atividade planejada'
                            : 'atividades planejadas'
                        }`}
                  </CardDescription>
                </div>
                <Button size="sm" onClick={() => openNewEventModal(anchorDate)}>
                  <Plus className="h-4 w-4" />
                  Agendar neste dia
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {anchorDayEvents.length === 0 ? (
                  <EmptyState
                    compact
                    icon={CalendarIcon}
                    title="Agenda livre neste dia"
                    description="Aproveite para planejar gravações, edições, reuniões ou compromissos pessoais."
                    action={
                      <Button
                        size="sm"
                        onClick={() => openNewEventModal(anchorDate)}
                      >
                        <Plus className="h-4 w-4" />
                        Criar compromisso
                      </Button>
                    }
                  />
                ) : (
                  anchorDayEvents.map((ev) => (
                    <EventCard
                      key={ev.id}
                      event={ev}
                      onToggleComplete={(item) => void handleToggleEventComplete(item)}
                      onReschedule={setRescheduleEvent}
                      onEdit={(item) => {
                        setEditingEvent(item)
                        setEventFormOpen(true)
                      }}
                      onDelete={setDeletingEvent}
                    />
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* ABA DE TAREFAS E LEMBRETES */
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <div>
              <CardTitle>Lista de tarefas</CardTitle>
              <CardDescription>
                Acompanhe pendências operacionais por prioridade e prazo
              </CardDescription>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setEditingTask(null)
                setTaskFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Nova tarefa
            </Button>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <EmptyState
                compact
                icon={ListTodo}
                title="Você ainda não criou nenhuma tarefa"
                description="Use tarefas para lembrar de enviar orçamentos, separar produtos, revisar roteiros ou emitir notas fiscais."
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingTask(null)
                      setTaskFormOpen(true)
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Criar primeira tarefa
                  </Button>
                }
              />
            ) : filteredTasks.length === 0 ? (
              <EmptyState
                compact
                icon={Search}
                title="Nenhuma tarefa com os filtros atuais"
                description="Altere o filtro de status ou o termo pesquisado para visualizar outras tarefas."
              />
            ) : (
              <div className="divide-y divide-creora-border">
                {filteredTasks.map((task) => {
                  const isDone = task.status === 'completed'
                  const dueDiff = diffDaysFromToday(task.due_date)
                  const isOverdue = !isDone && dueDiff !== null && dueDiff < 0

                  return (
                    <div
                      key={task.id}
                      className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleTaskComplete(task)}
                          aria-label={
                            isDone
                              ? `Reabrir tarefa ${task.title}`
                              : `Concluir tarefa ${task.title}`
                          }
                          className="mt-0.5 shrink-0 text-creora-purple hover:opacity-80 cursor-pointer"
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-5 w-5 text-status-success-text" />
                          ) : (
                            <Circle className="h-5 w-5 text-creora-muted" />
                          )}
                        </button>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={cn(
                                'text-sm font-semibold text-creora-text',
                                isDone && 'line-through text-creora-muted'
                              )}
                            >
                              {task.title}
                            </p>
                            <Badge variant={TASK_PRIORITY_TONE[task.priority]}>
                              {TASK_PRIORITY_LABELS[task.priority]}
                            </Badge>
                            <Badge variant={TASK_STATUS_TONE[task.status]}>
                              {TASK_STATUS_LABELS[task.status]}
                            </Badge>
                            {isOverdue && <Badge variant="danger">Atrasada</Badge>}
                          </div>

                          {task.description && (
                            <p className="text-xs text-creora-muted">
                              {task.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2 text-xs text-creora-muted">
                            {task.due_date && (
                              <span
                                className={cn(
                                  isOverdue &&
                                    'font-medium text-status-danger-text'
                                )}
                              >
                                Prazo: {formatDate(task.due_date)}
                              </span>
                            )}
                            {task.brands && (
                              <Link
                                to={`/marcas/${task.brands.id}`}
                                className="font-medium text-creora-purple hover:underline"
                              >
                                • {task.brands.name}
                              </Link>
                            )}
                            {task.campaigns && (
                              <Link
                                to={`/campanhas/${task.campaigns.id}`}
                                className="hover:text-creora-purple hover:underline"
                              >
                                • {task.campaigns.name}
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(task)
                            setTaskFormOpen(true)
                          }}
                          aria-label={`Editar ${task.title}`}
                          className="rounded-lg p-1.5 text-creora-muted hover:bg-creora-bg hover:text-creora-text cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTask(task)}
                          aria-label={`Excluir ${task.title}`}
                          className="rounded-lg p-1.5 text-creora-muted hover:bg-status-danger-bg hover:text-status-danger-text cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modais de Evento */}
      <EventFormModal
        open={eventFormOpen}
        onClose={() => {
          setEventFormOpen(false)
          setEditingEvent(null)
        }}
        eventToEdit={editingEvent}
        defaultDate={newEventDefaultDate}
        onSaved={(saved) => {
          setEvents((prev) => {
            const exists = prev.some((e) => e.id === saved.id)
            const next = exists
              ? prev.map((e) => (e.id === saved.id ? saved : e))
              : [...prev, saved]
            return next.sort((a, b) => a.event_date.localeCompare(b.event_date))
          })
          setSelectedDay(saved.event_date)
        }}
      />

      <RescheduleModal
        event={rescheduleEvent}
        onClose={() => setRescheduleEvent(null)}
        onRescheduled={(updated) => {
          setEvents((prev) =>
            prev
              .map((e) => (e.id === updated.id ? updated : e))
              .sort((a, b) => a.event_date.localeCompare(b.event_date))
          )
          setSelectedDay(updated.event_date)
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingEvent)}
        onClose={() => setDeletingEvent(null)}
        onConfirm={() => void handleConfirmDeleteEvent()}
        isLoading={isDeletingEvent}
        title="Excluir compromisso"
        description={
          deletingEvent
            ? `Tem certeza que deseja excluir "${deletingEvent.title}" da sua agenda?`
            : ''
        }
      />

      {/* Modais de Tarefa */}
      <TaskFormModal
        open={taskFormOpen}
        onClose={() => {
          setTaskFormOpen(false)
          setEditingTask(null)
        }}
        taskToEdit={editingTask}
        onSaved={(saved) => {
          setTasks((prev) => {
            const exists = prev.some((t) => t.id === saved.id)
            return exists
              ? prev.map((t) => (t.id === saved.id ? saved : t))
              : [saved, ...prev]
          })
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingTask)}
        onClose={() => setDeletingTask(null)}
        onConfirm={() => void handleConfirmDeleteTask()}
        isLoading={isDeletingTask}
        title="Excluir tarefa"
        description={
          deletingTask
            ? `Confirma a exclusão da tarefa "${deletingTask.title}"?`
            : ''
        }
      />
    </div>
  )
}
