import { getSupabase } from '@/lib/supabase'
import type {
  CalendarEvent,
  CalendarEventStatus,
  CalendarEventType,
  Campaign,
  Deliverable,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '@/types/database'

export interface CalendarEventInput {
  title: string
  event_type: CalendarEventType
  brand_id?: string | null
  campaign_id?: string | null
  deliverable_id?: string | null
  event_date: string
  start_time?: string | null
  end_time?: string | null
  location?: string | null
  description?: string | null
  reminder_minutes?: number | null
  status: CalendarEventStatus
  source_key?: string | null
}

export interface TaskInput {
  title: string
  description?: string | null
  brand_id?: string | null
  campaign_id?: string | null
  due_date?: string | null
  priority: TaskPriority
  status: TaskStatus
}

export interface SuggestedCampaignEvent {
  sourceKey: string
  title: string
  eventType: CalendarEventType
  eventDate: string
  deliverableId: string | null
  originLabel: string
  alreadyScheduled: boolean
}

function clean(value?: string | null): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

function buildEventPayload(input: CalendarEventInput) {
  return {
    title: input.title.trim(),
    event_type: input.event_type,
    brand_id: clean(input.brand_id),
    campaign_id: clean(input.campaign_id),
    deliverable_id: clean(input.deliverable_id),
    event_date: input.event_date,
    start_time: clean(input.start_time),
    end_time: clean(input.end_time),
    location: clean(input.location),
    description: clean(input.description),
    reminder_minutes: input.reminder_minutes ?? null,
    status: input.status,
    ...(input.source_key !== undefined ? { source_key: clean(input.source_key) } : {}),
  }
}

export async function listCalendarEvents(): Promise<CalendarEvent[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('calendar_events')
    .select('*, brands(id, name), campaigns(id, name)')
    .order('event_date', { ascending: true })
    .order('start_time', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })

  if (error) {
    throw new Error(`Erro ao carregar eventos da agenda: ${error.message}`)
  }

  return (data ?? []) as CalendarEvent[]
}

export async function createCalendarEvent(
  userId: string,
  input: CalendarEventInput
): Promise<CalendarEvent> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('calendar_events')
    .insert({ user_id: userId, ...buildEventPayload(input) })
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('Este compromisso já foi adicionado à agenda.')
    }
    throw new Error(`Erro ao criar evento: ${error.message}`)
  }

  return data as CalendarEvent
}

export async function updateCalendarEvent(
  userId: string,
  eventId: string,
  input: CalendarEventInput
): Promise<CalendarEvent> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('calendar_events')
    .update(buildEventPayload(input))
    .eq('id', eventId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) {
    throw new Error(`Erro ao atualizar evento: ${error.message}`)
  }

  return data as CalendarEvent
}

export async function rescheduleCalendarEvent(
  userId: string,
  eventId: string,
  params: {
    event_date: string
    start_time?: string | null
    end_time?: string | null
  }
): Promise<CalendarEvent> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('calendar_events')
    .update({
      event_date: params.event_date,
      start_time: clean(params.start_time),
      end_time: clean(params.end_time),
      status: 'scheduled',
    })
    .eq('id', eventId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) {
    throw new Error(`Erro ao reagendar compromisso: ${error.message}`)
  }

  return data as CalendarEvent
}

export async function updateCalendarEventStatus(
  userId: string,
  eventId: string,
  status: CalendarEventStatus
): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('calendar_events')
    .update({ status })
    .eq('id', eventId)
    .eq('user_id', userId)

  if (error) {
    throw new Error(`Erro ao atualizar status do evento: ${error.message}`)
  }
}

export async function deleteCalendarEvent(
  userId: string,
  eventId: string
): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('calendar_events')
    .delete()
    .eq('id', eventId)
    .eq('user_id', userId)

  if (error) {
    throw new Error(`Erro ao excluir evento: ${error.message}`)
  }
}

// ============================================================================
// SINCRONIZAÇÃO OPCIONAL CAMPANHA -> AGENDA (SEM DUPLICIDADE)
// ============================================================================

export async function getCampaignSuggestedEvents(
  campaign: Campaign,
  deliverables: Deliverable[]
): Promise<SuggestedCampaignEvent[]> {
  const supabase = getSupabase()
  const { data: existing, error } = await supabase
    .from('calendar_events')
    .select('id, source_key, deliverable_id, event_type, event_date, status')
    .eq('campaign_id', campaign.id)
    .neq('status', 'cancelled')

  if (error) {
    throw new Error(`Erro ao verificar eventos da campanha: ${error.message}`)
  }

  const existingList = existing ?? []
  const existingSourceKeys = new Set(
    existingList.map((e) => e.source_key).filter(Boolean)
  )

  const hasMatch = (
    sourceKey: string,
    deliverableId: string | null,
    eventType: CalendarEventType,
    eventDate: string
  ) => {
    if (existingSourceKeys.has(sourceKey)) return true
    return existingList.some(
      (e) =>
        e.deliverable_id === deliverableId &&
        e.event_type === eventType &&
        e.event_date === eventDate
    )
  }

  const suggestions: SuggestedCampaignEvent[] = []

  if (campaign.due_date) {
    const key = `campaign:${campaign.id}:delivery`
    suggestions.push({
      sourceKey: key,
      title: `Entrega final: ${campaign.name}`,
      eventType: 'delivery',
      eventDate: campaign.due_date,
      deliverableId: null,
      originLabel: 'Prazo final da campanha',
      alreadyScheduled: hasMatch(key, null, 'delivery', campaign.due_date),
    })
  }

  for (const d of deliverables) {
    if (d.recording_date) {
      const key = `deliverable:${d.id}:recording`
      suggestions.push({
        sourceKey: key,
        title: `Gravação: ${d.title}`,
        eventType: 'recording',
        eventDate: d.recording_date,
        deliverableId: d.id,
        originLabel: `Entregável (${d.title})`,
        alreadyScheduled: hasMatch(key, d.id, 'recording', d.recording_date),
      })
    }
    if (d.editing_date) {
      const key = `deliverable:${d.id}:editing`
      suggestions.push({
        sourceKey: key,
        title: `Edição: ${d.title}`,
        eventType: 'editing',
        eventDate: d.editing_date,
        deliverableId: d.id,
        originLabel: `Entregável (${d.title})`,
        alreadyScheduled: hasMatch(key, d.id, 'editing', d.editing_date),
      })
    }
    if (d.submission_date) {
      const key = `deliverable:${d.id}:delivery`
      suggestions.push({
        sourceKey: key,
        title: `Envio: ${d.title}`,
        eventType: 'delivery',
        eventDate: d.submission_date,
        deliverableId: d.id,
        originLabel: `Entregável (${d.title})`,
        alreadyScheduled: hasMatch(key, d.id, 'delivery', d.submission_date),
      })
    }
    if (d.publish_date) {
      const key = `deliverable:${d.id}:publication`
      suggestions.push({
        sourceKey: key,
        title: `Publicação: ${d.title}`,
        eventType: 'publication',
        eventDate: d.publish_date,
        deliverableId: d.id,
        originLabel: `Entregável (${d.title})`,
        alreadyScheduled: hasMatch(key, d.id, 'publication', d.publish_date),
      })
    }
  }

  return suggestions.sort((a, b) => a.eventDate.localeCompare(b.eventDate))
}

export async function syncSuggestedEventsToAgenda(params: {
  userId: string
  campaign: Campaign
  items: SuggestedCampaignEvent[]
  reminderMinutes: number | null
}): Promise<number> {
  const supabase = getSupabase()
  const freshItems = params.items.filter((i) => !i.alreadyScheduled)
  if (freshItems.length === 0) return 0

  // Re-verifica no banco para evitar condição de corrida / duplicidade
  const freshKeys = freshItems.map((i) => i.sourceKey)
  const { data: existingRows } = await supabase
    .from('calendar_events')
    .select('source_key')
    .eq('user_id', params.userId)
    .in('source_key', freshKeys)
    .neq('status', 'cancelled')

  const alreadyExistsSet = new Set(
    (existingRows ?? []).map((r) => r.source_key).filter(Boolean)
  )

  const rowsToInsert = freshItems
    .filter((item) => !alreadyExistsSet.has(item.sourceKey))
    .map((item) => ({
      user_id: params.userId,
      brand_id: params.campaign.brand_id,
      campaign_id: params.campaign.id,
      deliverable_id: item.deliverableId,
      title: item.title,
      event_type: item.eventType,
      event_date: item.eventDate,
      reminder_minutes: params.reminderMinutes,
      status: 'scheduled' as const,
      source_key: item.sourceKey,
      description: `Gerado a partir da campanha "${params.campaign.name}".`,
    }))

  if (rowsToInsert.length === 0) return 0

  const { error } = await supabase.from('calendar_events').insert(rowsToInsert)

  if (error) {
    if (error.code === '23505') {
      throw new Error('Alguns compromissos já estavam presentes na sua agenda.')
    }
    throw new Error(`Erro ao enviar eventos para a agenda: ${error.message}`)
  }

  return rowsToInsert.length
}

// ============================================================================
// TAREFAS E LEMBRETES
// ============================================================================

export async function listTasks(): Promise<TaskItem[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('tasks')
    .select('*, brands(id, name), campaigns(id, name)')
    .order('status', { ascending: true })
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Erro ao carregar tarefas: ${error.message}`)
  }

  return (data ?? []) as TaskItem[]
}

export async function createTask(userId: string, input: TaskInput): Promise<TaskItem> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      title: input.title.trim(),
      description: clean(input.description),
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      due_date: clean(input.due_date),
      priority: input.priority,
      status: input.status,
    })
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) {
    throw new Error(`Erro ao criar tarefa: ${error.message}`)
  }

  return data as TaskItem
}

export async function updateTask(
  userId: string,
  taskId: string,
  input: TaskInput
): Promise<TaskItem> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('tasks')
    .update({
      title: input.title.trim(),
      description: clean(input.description),
      brand_id: clean(input.brand_id),
      campaign_id: clean(input.campaign_id),
      due_date: clean(input.due_date),
      priority: input.priority,
      status: input.status,
    })
    .eq('id', taskId)
    .eq('user_id', userId)
    .select('*, brands(id, name), campaigns(id, name)')
    .single()

  if (error) {
    throw new Error(`Erro ao atualizar tarefa: ${error.message}`)
  }

  return data as TaskItem
}

export async function updateTaskStatus(
  userId: string,
  taskId: string,
  status: TaskStatus
): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('tasks')
    .update({ status })
    .eq('id', taskId)
    .eq('user_id', userId)

  if (error) {
    throw new Error(`Erro ao atualizar tarefa: ${error.message}`)
  }
}

export async function deleteTask(userId: string, taskId: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .eq('user_id', userId)

  if (error) {
    throw new Error(`Erro ao excluir tarefa: ${error.message}`)
  }
}
