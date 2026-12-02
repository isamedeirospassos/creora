-- ============================================================================
-- CREORA — Migration 00006: Sistema de Planos, Assinaturas, Trial e Limites
-- IMPORTANTE: Esta migration é aditiva e NÃO apaga nem recria tabelas existentes.
-- Rode no SQL Editor do Supabase após as migrations 00001..00005.
-- ============================================================================

-- ============================================================================
-- 1. SUBSCRIPTION_PLANS (Planos disponíveis na plataforma)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE CHECK (slug IN ('free', 'creator', 'creator_pro')),
  description TEXT NOT NULL,
  monthly_price NUMERIC(10, 2) NOT NULL CHECK (monthly_price >= 0),
  annual_price NUMERIC(10, 2),
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_subscription_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER trg_subscription_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Seed idempotente dos 3 planos oficiais da CREORA
INSERT INTO public.subscription_plans (
  name,
  slug,
  description,
  monthly_price,
  annual_price,
  features,
  limits,
  sort_order,
  is_active
)
VALUES
  (
    'Free',
    'free',
    'Para quem está começando.',
    0.00,
    0.00,
    '[
      "Até 2 marcas cadastradas",
      "Até 3 campanhas ativas",
      "Controle básico de entregáveis",
      "Agenda básica",
      "Controle financeiro básico",
      "Dashboard com indicadores básicos"
    ]'::jsonb,
    '{
      "max_brands": 2,
      "max_active_campaigns": 3,
      "max_deliverables_per_campaign": 5,
      "agenda_full": false,
      "finance_full": false,
      "barter_management": false,
      "products": false,
      "ideas_scripts": false,
      "dashboard_full": false,
      "reports_basic": false,
      "kanban": false,
      "reports_advanced": false,
      "contracts": false,
      "image_rights": false,
      "export_reports": false,
      "advanced_notifications": false,
      "advanced_analytics": false
    }'::jsonb,
    1,
    TRUE
  ),
  (
    'Creator',
    'creator',
    'Para criadoras que querem organizar e profissionalizar sua rotina.',
    19.90,
    199.00,
    '[
      "Marcas ilimitadas",
      "Até 15 campanhas ativas",
      "Agenda completa",
      "Controle financeiro completo",
      "Controle de pagamentos recebidos e pendentes",
      "Gestão de permutas",
      "Cadastro de produtos recebidos",
      "Banco de ideias e roteiros",
      "Controle de entregáveis",
      "Dashboard completo",
      "Relatórios básicos"
    ]'::jsonb,
    '{
      "max_brands": null,
      "max_active_campaigns": 15,
      "max_deliverables_per_campaign": 20,
      "agenda_full": true,
      "finance_full": true,
      "barter_management": true,
      "products": true,
      "ideas_scripts": true,
      "dashboard_full": true,
      "reports_basic": true,
      "kanban": false,
      "reports_advanced": false,
      "contracts": false,
      "image_rights": false,
      "export_reports": false,
      "advanced_notifications": false,
      "advanced_analytics": false
    }'::jsonb,
    2,
    TRUE
  ),
  (
    'Creator Pro',
    'creator_pro',
    'Para criadoras que desejam uma gestão mais avançada do negócio.',
    34.90,
    349.00,
    '[
      "Tudo do plano Creator",
      "Campanhas ilimitadas",
      "Entregáveis ilimitados",
      "Kanban completo",
      "Relatórios avançados",
      "Gestão de contratos",
      "Controle de direitos de uso de imagem",
      "Exportação de dados e relatórios (PDF e Excel)",
      "Notificações e lembretes avançados",
      "Indicadores avançados de desempenho e faturamento"
    ]'::jsonb,
    '{
      "max_brands": null,
      "max_active_campaigns": null,
      "max_deliverables_per_campaign": null,
      "agenda_full": true,
      "finance_full": true,
      "barter_management": true,
      "products": true,
      "ideas_scripts": true,
      "dashboard_full": true,
      "reports_basic": true,
      "kanban": true,
      "reports_advanced": true,
      "contracts": true,
      "image_rights": true,
      "export_reports": true,
      "advanced_notifications": true,
      "advanced_analytics": true
    }'::jsonb,
    3,
    TRUE
  )
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  monthly_price = EXCLUDED.monthly_price,
  annual_price = EXCLUDED.annual_price,
  features = EXCLUDED.features,
  limits = EXCLUDED.limits,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;

-- ============================================================================
-- 2. USER_SUBSCRIPTIONS (Assinatura atual de cada usuária)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id),
  scheduled_plan_id UUID REFERENCES public.subscription_plans(id),
  status TEXT NOT NULL DEFAULT 'trialing'
    CHECK (status IN ('trialing', 'active', 'past_due', 'canceled', 'expired')),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly'
    CHECK (billing_cycle IN ('monthly', 'annual')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  canceled_at TIMESTAMPTZ,
  trial_ends_at TIMESTAMPTZ,
  payment_provider TEXT
    CHECK (payment_provider IS NULL OR payment_provider IN ('stripe', 'asaas')),
  provider_customer_id TEXT,
  provider_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user
  ON public.user_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_provider_sub
  ON public.user_subscriptions (provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_user_subscriptions_updated_at ON public.user_subscriptions;
CREATE TRIGGER trg_user_subscriptions_updated_at
  BEFORE UPDATE ON public.user_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. SUBSCRIPTION_PAYMENTS (Histórico de cobranças da assinatura)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES public.user_subscriptions(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'canceled')),
  payment_method TEXT,
  payment_provider TEXT
    CHECK (payment_provider IS NULL OR payment_provider IN ('stripe', 'asaas')),
  provider_payment_id TEXT UNIQUE,
  invoice_url TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_user
  ON public.subscription_payments (user_id, created_at DESC);

-- ============================================================================
-- 4. RLS PARA PLANOS, ASSINATURAS E HISTÓRICO DE PAGAMENTOS
-- ============================================================================
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

-- Planos ativos podem ser consultados por qualquer visitante ou usuária autenticada
DROP POLICY IF EXISTS "subscription_plans_public_read" ON public.subscription_plans;
CREATE POLICY "subscription_plans_public_read" ON public.subscription_plans
  FOR SELECT USING (is_active = TRUE);

-- Cada usuária visualiza exclusivamente sua própria assinatura (escritas somente via RPC/webhook)
DROP POLICY IF EXISTS "user_subscriptions_select_own" ON public.user_subscriptions;
CREATE POLICY "user_subscriptions_select_own" ON public.user_subscriptions
  FOR SELECT USING (auth.uid() = user_id);

-- Cada usuária visualiza exclusivamente seu próprio histórico de pagamentos
DROP POLICY IF EXISTS "subscription_payments_select_own" ON public.subscription_payments;
CREATE POLICY "subscription_payments_select_own" ON public.subscription_payments
  FOR SELECT USING (auth.uid() = user_id);

-- ============================================================================
-- 5. INICIALIZAÇÃO DO TRIAL DE 7 DIAS (CREATOR PRO) E EXPIRAÇÃO AUTOMÁTICA
-- ============================================================================
CREATE OR REPLACE FUNCTION public.init_user_trial_subscription(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pro_plan_id UUID;
BEGIN
  SELECT id INTO v_pro_plan_id
  FROM public.subscription_plans
  WHERE slug = 'creator_pro'
  LIMIT 1;

  IF v_pro_plan_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.user_subscriptions (
    user_id,
    plan_id,
    status,
    billing_cycle,
    started_at,
    current_period_start,
    current_period_end,
    trial_ends_at
  )
  VALUES (
    p_user_id,
    v_pro_plan_id,
    'trialing',
    'monthly',
    NOW(),
    NOW(),
    NOW() + INTERVAL '7 days',
    NOW() + INTERVAL '7 days'
  )
  ON CONFLICT (user_id) DO NOTHING;
END;
$$;

-- Atualiza handle_new_user() para criar o perfil + iniciar automaticamente 7 dias de Creator Pro
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    COALESCE(NEW.email, ''),
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'avatar_url'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'picture'), '')
    )
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = CASE
          WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name
          ELSE public.profiles.full_name
        END,
        avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url);

  PERFORM public.init_user_trial_subscription(NEW.id);
  RETURN NEW;
END;
$$;

-- Backfill seguro para usuárias já existentes que ainda não possuem assinatura registrada
INSERT INTO public.user_subscriptions (
  user_id,
  plan_id,
  status,
  billing_cycle,
  started_at,
  current_period_start,
  current_period_end,
  trial_ends_at
)
SELECT
  u.id,
  sp.id,
  'trialing',
  'monthly',
  NOW(),
  NOW(),
  NOW() + INTERVAL '7 days',
  NOW() + INTERVAL '7 days'
FROM auth.users u
CROSS JOIN LATERAL (
  SELECT id FROM public.subscription_plans WHERE slug = 'creator_pro' LIMIT 1
) sp
LEFT JOIN public.user_subscriptions us ON us.user_id = u.id
WHERE us.id IS NULL;

-- ============================================================================
-- 6. SINCRONIZAÇÃO DE EXPIRAÇÃO/DOWNGRADE E RESOLUÇÃO DO PLANO EFETIVO NO BACKEND
-- ============================================================================
CREATE OR REPLACE FUNCTION public.reconcile_user_subscription(p_user_id UUID)
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.user_subscriptions%ROWTYPE;
  v_free_id UUID;
BEGIN
  SELECT id INTO v_free_id
  FROM public.subscription_plans
  WHERE slug = 'free'
  LIMIT 1;

  SELECT * INTO v_sub
  FROM public.user_subscriptions
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    PERFORM public.init_user_trial_subscription(p_user_id);
    SELECT * INTO v_sub
    FROM public.user_subscriptions
    WHERE user_id = p_user_id;
    RETURN v_sub;
  END IF;

  -- Trial expirado sem assinatura paga -> retorna ao Free preservando todos os dados
  IF v_sub.status = 'trialing'
     AND v_sub.trial_ends_at IS NOT NULL
     AND v_sub.trial_ends_at <= NOW() THEN
    UPDATE public.user_subscriptions
    SET
      plan_id = v_free_id,
      scheduled_plan_id = NULL,
      status = 'active',
      cancel_at_period_end = FALSE,
      current_period_start = NOW(),
      current_period_end = NULL
    WHERE id = v_sub.id
    RETURNING * INTO v_sub;
    RETURN v_sub;
  END IF;

  -- Assinatura cancelada ou com downgrade agendado cujo ciclo encerrou
  IF v_sub.current_period_end IS NOT NULL
     AND v_sub.current_period_end <= NOW() THEN
    IF v_sub.cancel_at_period_end OR v_sub.status IN ('canceled', 'expired') THEN
      UPDATE public.user_subscriptions
      SET
        plan_id = COALESCE(v_sub.scheduled_plan_id, v_free_id),
        scheduled_plan_id = NULL,
        status = 'active',
        cancel_at_period_end = FALSE,
        current_period_start = NOW(),
        current_period_end = NULL,
        provider_subscription_id = CASE
          WHEN COALESCE(v_sub.scheduled_plan_id, v_free_id) = v_free_id THEN NULL
          ELSE provider_subscription_id
        END
      WHERE id = v_sub.id
      RETURNING * INTO v_sub;
    ELSIF v_sub.scheduled_plan_id IS NOT NULL THEN
      -- Aplica downgrade agendado para plano gratuito no fim do ciclo
      IF v_sub.scheduled_plan_id = v_free_id THEN
        UPDATE public.user_subscriptions
        SET
          plan_id = v_free_id,
          scheduled_plan_id = NULL,
          status = 'active',
          cancel_at_period_end = FALSE,
          current_period_start = NOW(),
          current_period_end = NULL,
          provider_subscription_id = NULL
        WHERE id = v_sub.id
        RETURNING * INTO v_sub;
      END IF;
    END IF;
  END IF;

  RETURN v_sub;
END;
$$;

-- Função pura usada pelos triggers do PostgreSQL para decidir qual plano está em vigor
CREATE OR REPLACE FUNCTION public.get_effective_plan_slug(p_user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.user_subscriptions%ROWTYPE;
  v_slug TEXT;
BEGIN
  SELECT * INTO v_sub
  FROM public.user_subscriptions
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN 'free';
  END IF;

  IF v_sub.status = 'trialing' THEN
    IF v_sub.trial_ends_at IS NULL OR v_sub.trial_ends_at > NOW() THEN
      RETURN 'creator_pro';
    END IF;
    RETURN 'free';
  END IF;

  IF v_sub.status = 'active' THEN
    IF v_sub.current_period_end IS NULL OR v_sub.current_period_end > NOW() THEN
      SELECT slug INTO v_slug
      FROM public.subscription_plans
      WHERE id = v_sub.plan_id;
      RETURN COALESCE(v_slug, 'free');
    END IF;
    RETURN 'free';
  END IF;

  -- past_due, canceled após término ou expired retornam às regras do Free
  IF v_sub.status = 'canceled'
     AND v_sub.current_period_end IS NOT NULL
     AND v_sub.current_period_end > NOW() THEN
    SELECT slug INTO v_slug
    FROM public.subscription_plans
    WHERE id = v_sub.plan_id;
    RETURN COALESCE(v_slug, 'free');
  END IF;

  RETURN 'free';
END;
$$;

-- ============================================================================
-- 7. RPCs SEGURAS PARA CLIENTE (Consulta, Downgrade agendado, Cancelamento)
--    OBS: Upgrades para planos pagos NUNCA acontecem por RPC aberta —
--    apenas via webhook autenticado do gateway de pagamento.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.ensure_my_subscription()
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuária não autenticada.';
  END IF;
  RETURN public.reconcile_user_subscription(v_uid);
END;
$$;

CREATE OR REPLACE FUNCTION public.request_my_subscription_downgrade(p_target_slug TEXT)
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_sub public.user_subscriptions%ROWTYPE;
  v_current_plan public.subscription_plans%ROWTYPE;
  v_target_plan public.subscription_plans%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuária não autenticada.';
  END IF;

  v_sub := public.reconcile_user_subscription(v_uid);

  SELECT * INTO v_current_plan FROM public.subscription_plans WHERE id = v_sub.plan_id;
  SELECT * INTO v_target_plan FROM public.subscription_plans WHERE slug = p_target_slug AND is_active = TRUE;

  IF v_target_plan.id IS NULL THEN
    RAISE EXCEPTION 'Plano de destino inválido.';
  END IF;

  IF v_target_plan.monthly_price >= v_current_plan.monthly_price AND v_sub.status <> 'trialing' THEN
    RAISE EXCEPTION 'Para fazer upgrade para um plano superior, utilize o checkout de pagamento.';
  END IF;

  -- Se estiver em período de teste gratuito, troca imediatamente para o plano escolhido se for Free
  IF v_sub.status = 'trialing' AND v_target_plan.slug = 'free' THEN
    UPDATE public.user_subscriptions
    SET
      plan_id = v_target_plan.id,
      scheduled_plan_id = NULL,
      status = 'active',
      cancel_at_period_end = FALSE,
      current_period_start = NOW(),
      current_period_end = NULL,
      trial_ends_at = NOW()
    WHERE id = v_sub.id
    RETURNING * INTO v_sub;
    RETURN v_sub;
  END IF;

  -- Para assinaturas pagas ativas, agenda o downgrade para o fim do ciclo atual (preservando dados)
  UPDATE public.user_subscriptions
  SET
    scheduled_plan_id = v_target_plan.id,
    cancel_at_period_end = (v_target_plan.slug = 'free')
  WHERE id = v_sub.id
  RETURNING * INTO v_sub;

  RETURN v_sub;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_my_subscription()
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_sub public.user_subscriptions%ROWTYPE;
  v_free_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuária não autenticada.';
  END IF;

  v_sub := public.reconcile_user_subscription(v_uid);

  SELECT id INTO v_free_id FROM public.subscription_plans WHERE slug = 'free' LIMIT 1;

  IF v_sub.plan_id = v_free_id AND v_sub.status <> 'trialing' THEN
    RETURN v_sub;
  END IF;

  IF v_sub.status = 'trialing' THEN
    UPDATE public.user_subscriptions
    SET
      plan_id = v_free_id,
      scheduled_plan_id = NULL,
      status = 'active',
      cancel_at_period_end = FALSE,
      canceled_at = NOW(),
      trial_ends_at = NOW(),
      current_period_end = NULL
    WHERE id = v_sub.id
    RETURNING * INTO v_sub;
    RETURN v_sub;
  END IF;

  UPDATE public.user_subscriptions
  SET
    scheduled_plan_id = v_free_id,
    cancel_at_period_end = TRUE,
    canceled_at = NOW()
  WHERE id = v_sub.id
  RETURNING * INTO v_sub;

  RETURN v_sub;
END;
$$;

-- ============================================================================
-- 8. TRIGGERS DE CONTROLE REAL DE LIMITES E PERMISSÕES NO BANCO DE DADOS
--    OBS: Apenas INSERT (ou reativação de campanha) é validado — SELECT/UPDATE/DELETE
--    dos registros já existentes nunca são bloqueados após downgrade/cancelamento!
-- ============================================================================

-- A) Limite de Marcas (Free: até 2 marcas; Creator/Creator Pro: ilimitado)
CREATE OR REPLACE FUNCTION public.enforce_brand_plan_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan TEXT;
  v_count INTEGER;
BEGIN
  v_plan := public.get_effective_plan_slug(NEW.user_id);
  IF v_plan = 'free' THEN
    SELECT COUNT(*) INTO v_count
    FROM public.brands
    WHERE user_id = NEW.user_id;

    IF v_count >= 2 THEN
      RAISE EXCEPTION 'CREORA_PLAN_LIMIT:brands:2:O plano Free permite até 2 marcas cadastradas. Faça upgrade para o plano Creator para cadastrar marcas ilimitadas.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_brand_plan_limit ON public.brands;
CREATE TRIGGER trg_enforce_brand_plan_limit
  BEFORE INSERT ON public.brands
  FOR EACH ROW EXECUTE FUNCTION public.enforce_brand_plan_limit();

-- B) Limite de Campanhas Ativas (Free: até 3; Creator: até 15; Creator Pro: ilimitado)
CREATE OR REPLACE FUNCTION public.enforce_campaign_plan_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan TEXT;
  v_active_count INTEGER;
  v_is_becoming_active BOOLEAN;
BEGIN
  IF NEW.status IN ('delivered', 'cancelled') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    v_is_becoming_active := OLD.status IN ('delivered', 'cancelled');
    IF NOT v_is_becoming_active THEN
      -- Já era uma campanha ativa sendo editada; nunca bloqueia edição
      RETURN NEW;
    END IF;
  END IF;

  v_plan := public.get_effective_plan_slug(NEW.user_id);

  IF v_plan = 'free' THEN
    SELECT COUNT(*) INTO v_active_count
    FROM public.campaigns
    WHERE user_id = NEW.user_id
      AND status NOT IN ('delivered', 'cancelled');

    IF v_active_count >= 3 THEN
      RAISE EXCEPTION 'CREORA_PLAN_LIMIT:campaigns:3:O plano Free permite até 3 campanhas ativas. Conclua uma campanha ou faça upgrade para continuar.';
    END IF;
  ELSIF v_plan = 'creator' THEN
    SELECT COUNT(*) INTO v_active_count
    FROM public.campaigns
    WHERE user_id = NEW.user_id
      AND status NOT IN ('delivered', 'cancelled');

    IF v_active_count >= 15 THEN
      RAISE EXCEPTION 'CREORA_PLAN_LIMIT:campaigns:15:O plano Creator permite até 15 campanhas ativas. Faça upgrade para o Creator Pro para ter campanhas ilimitadas.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_campaign_plan_limit ON public.campaigns;
CREATE TRIGGER trg_enforce_campaign_plan_limit
  BEFORE INSERT OR UPDATE OF status ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.enforce_campaign_plan_limit();

-- C) Limite de Entregáveis por Campanha (Free: 5; Creator: 20; Creator Pro: ilimitado)
CREATE OR REPLACE FUNCTION public.enforce_deliverable_plan_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan TEXT;
  v_count INTEGER;
BEGIN
  v_plan := public.get_effective_plan_slug(NEW.user_id);

  IF v_plan IN ('free', 'creator') THEN
    SELECT COUNT(*) INTO v_count
    FROM public.deliverables
    WHERE campaign_id = NEW.campaign_id;

    IF v_plan = 'free' AND v_count >= 5 THEN
      RAISE EXCEPTION 'CREORA_PLAN_LIMIT:deliverables:5:O plano Free permite até 5 entregáveis por campanha. Faça upgrade para liberar mais entregáveis.';
    ELSIF v_plan = 'creator' AND v_count >= 20 THEN
      RAISE EXCEPTION 'CREORA_PLAN_LIMIT:deliverables:20:O plano Creator permite até 20 entregáveis por campanha. Faça upgrade para o Creator Pro para entregáveis ilimitados.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_deliverable_plan_limit ON public.deliverables;
CREATE TRIGGER trg_enforce_deliverable_plan_limit
  BEFORE INSERT ON public.deliverables
  FOR EACH ROW EXECUTE FUNCTION public.enforce_deliverable_plan_limit();

-- D) Módulos exclusivos de planos pagos ao criar novos registros (dados existentes seguem visíveis)
CREATE OR REPLACE FUNCTION public.enforce_creator_plus_module_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan TEXT;
BEGIN
  v_plan := public.get_effective_plan_slug(NEW.user_id);

  IF TG_TABLE_NAME = 'contracts' AND v_plan <> 'creator_pro' THEN
    RAISE EXCEPTION 'CREORA_PLAN_FEATURE:contracts:creator_pro:A gestão de contratos e direitos de imagem é exclusiva do plano Creator Pro.';
  END IF;

  IF TG_TABLE_NAME IN ('products', 'ideas', 'scripts') AND v_plan = 'free' THEN
    RAISE EXCEPTION 'CREORA_PLAN_FEATURE:%:creator:Este recurso está disponível a partir do plano Creator.', TG_TABLE_NAME;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_contracts_plan ON public.contracts;
CREATE TRIGGER trg_enforce_contracts_plan
  BEFORE INSERT ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_creator_plus_module_limit();

DROP TRIGGER IF EXISTS trg_enforce_products_plan ON public.products;
CREATE TRIGGER trg_enforce_products_plan
  BEFORE INSERT ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_creator_plus_module_limit();

DROP TRIGGER IF EXISTS trg_enforce_ideas_plan ON public.ideas;
CREATE TRIGGER trg_enforce_ideas_plan
  BEFORE INSERT ON public.ideas
  FOR EACH ROW EXECUTE FUNCTION public.enforce_creator_plus_module_limit();

DROP TRIGGER IF EXISTS trg_enforce_scripts_plan ON public.scripts;
CREATE TRIGGER trg_enforce_scripts_plan
  BEFORE INSERT ON public.scripts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_creator_plus_module_limit();
