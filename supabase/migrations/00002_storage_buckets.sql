-- ============================================================================
-- CREORA — Migration 00002: Buckets de Storage e Políticas de Acesso (RLS)
-- Estrutura de pastas por usuária: {user_id}/{filename}
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('brand-logos', 'brand-logos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('product-photos', 'product-photos', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('documents', 'documents', false, 20971520, NULL)
ON CONFLICT (id) DO NOTHING;

-- Avatars: leitura pública para renderização de avatar, escrita restrita à própria pasta
DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_owner_insert" ON storage.objects;
CREATE POLICY "avatars_owner_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "avatars_owner_update" ON storage.objects;
CREATE POLICY "avatars_owner_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "avatars_owner_delete" ON storage.objects;
CREATE POLICY "avatars_owner_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Brand Logos: leitura autenticada/pública para exibição no app, escrita restrita à usuária
DROP POLICY IF EXISTS "brand_logos_public_read" ON storage.objects;
CREATE POLICY "brand_logos_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'brand-logos');

DROP POLICY IF EXISTS "brand_logos_owner_insert" ON storage.objects;
CREATE POLICY "brand_logos_owner_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'brand-logos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "brand_logos_owner_update" ON storage.objects;
CREATE POLICY "brand_logos_owner_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'brand-logos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "brand_logos_owner_delete" ON storage.objects;
CREATE POLICY "brand_logos_owner_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'brand-logos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Product Photos: escrita restrita à própria pasta
DROP POLICY IF EXISTS "product_photos_public_read" ON storage.objects;
CREATE POLICY "product_photos_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'product-photos');

DROP POLICY IF EXISTS "product_photos_owner_write" ON storage.objects;
CREATE POLICY "product_photos_owner_write" ON storage.objects
  FOR ALL USING (
    bucket_id = 'product-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id = 'product-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Documents (Contratos, Briefings, Comprovantes): 100% PRIVADO com RLS estrito
DROP POLICY IF EXISTS "documents_private_owner_only" ON storage.objects;
CREATE POLICY "documents_private_owner_only" ON storage.objects
  FOR ALL USING (
    bucket_id = 'documents'
    AND auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id = 'documents'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
