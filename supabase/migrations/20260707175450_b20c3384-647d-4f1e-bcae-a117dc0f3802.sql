
CREATE POLICY "delivery_proofs_insert_auth" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'delivery-proofs');
CREATE POLICY "delivery_proofs_read_auth" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'delivery-proofs');
