-- ============================================================================
-- CREORA — Migration 00007: Suporte ao provedor Mercado Pago nas assinaturas
-- Migration estritamente aditiva e segura: não recria tabelas nem apaga dados.
-- ============================================================================

DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  -- Atualizar CHECK constraint de payment_provider em user_subscriptions
  SELECT c.conname
    INTO v_constraint_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'public'
     AND t.relname = 'user_subscriptions'
     AND c.contype = 'c'
     AND pg_get_constraintdef(c.oid) ILIKE '%payment_provider%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.user_subscriptions DROP CONSTRAINT %I', v_constraint_name);
  END IF;

  ALTER TABLE public.user_subscriptions
    ADD CONSTRAINT user_subscriptions_payment_provider_check
    CHECK (payment_provider IS NULL OR payment_provider IN ('mercadopago', 'asaas', 'stripe'));

  -- Atualizar CHECK constraint de payment_provider em subscription_payments
  v_constraint_name := NULL;
  SELECT c.conname
    INTO v_constraint_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'public'
     AND t.relname = 'subscription_payments'
     AND c.contype = 'c'
     AND pg_get_constraintdef(c.oid) ILIKE '%payment_provider%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.subscription_payments DROP CONSTRAINT %I', v_constraint_name);
  END IF;

  ALTER TABLE public.subscription_payments
    ADD CONSTRAINT subscription_payments_payment_provider_check
    CHECK (payment_provider IS NULL OR payment_provider IN ('mercadopago', 'asaas', 'stripe'));
END;
$$;
