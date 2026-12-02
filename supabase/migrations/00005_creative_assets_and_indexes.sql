-- ============================================================================
-- CREORA — Migration 00005 (Etapas 4, 5 e 6):
-- Bucket de imagens para Ideias Criativas + índices adicionais de relatórios
-- Rode no SQL Editor do Supabase DEPOIS das migrations 00001..00004.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('idea-images', 'idea-images', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "idea_images_public_read" ON storage.objects;
CREATE POLICY "idea_images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'idea-images');

DROP POLICY IF EXISTS "idea_images_owner_write" ON storage.objects;
CREATE POLICY "idea_images_owner_write" ON storage.objects
  FOR ALL USING (
    bucket_id = 'idea-images'
    AND auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id = 'idea-images'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE INDEX IF NOT EXISTS idx_payments_campaign ON public.payments (campaign_id);
CREATE INDEX IF NOT EXISTS idx_attachments_contract ON public.attachments (contract_id);
CREATE INDEX IF NOT EXISTS idx_attachments_campaign ON public.attachments (campaign_id);
