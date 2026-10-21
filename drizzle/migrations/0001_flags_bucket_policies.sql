CREATE POLICY "users upload own flags" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'flags' AND (storage.foldername(name))[1] = auth.uid()::text);