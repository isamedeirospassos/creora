-- ============================================================================
-- CREORA — Migration 00004 (Etapa 3): Agenda, Gravações, Tarefas e Lembretes
-- Rode no SQL Editor do Supabase DEPOIS das migrations 00001, 00002 e 00003.
-- ============================================================================

-- Chave determinística opcional para eventos criados a partir de campanhas/entregáveis,
-- garantindo zero duplicidade mesmo em cliques repetidos. Eventos manuais mantêm source_key NULL.
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS source_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_calendar_events_unique_source_key
  ON public.calendar_events (user_id, source_key)
  WHERE source_key IS NOT NULL AND status <> 'cancelled';

CREATE INDEX IF NOT EXISTS idx_calendar_events_campaign
  ON public.calendar_events (campaign_id);

CREATE INDEX IF NOT EXISTS idx_tasks_user_brand_due
  ON public.tasks (user_id, brand_id, due_date);
