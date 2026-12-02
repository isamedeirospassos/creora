-- ============================================================================
-- CREORA — Migration 00003 (Etapa 2): evita campanhas duplicadas por marca
-- Rode no SQL Editor do Supabase DEPOIS das migrations 00001 e 00002.
-- ============================================================================

CREATE UNIQUE INDEX IF NOT EXISTS idx_campaigns_unique_name_per_brand
  ON public.campaigns (user_id, brand_id, lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_deliverables_campaign_status
  ON public.deliverables (campaign_id, status);
