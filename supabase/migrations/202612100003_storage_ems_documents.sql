-- Migration 003: Private Supabase Storage Bucket (ems-documents) & RLS Policies

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ems-documents',
  'ems-documents',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "ems_documents_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'ems-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR private.is_admin()
    )
  );

CREATE POLICY "ems_documents_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ems-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR private.is_admin()
    )
  );

CREATE POLICY "ems_documents_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'ems-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR private.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'ems-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR private.is_admin()
    )
  );

CREATE POLICY "ems_documents_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'ems-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR private.is_admin()
    )
  );
