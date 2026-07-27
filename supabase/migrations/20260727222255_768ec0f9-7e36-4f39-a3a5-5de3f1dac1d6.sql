
DROP POLICY IF EXISTS "delivery_proofs_insert_auth" ON storage.objects;
DROP POLICY IF EXISTS "delivery_proofs_read_auth" ON storage.objects;

CREATE POLICY "delivery_proofs_read_parties" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'delivery-proofs'
    AND public.is_order_party(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "delivery_proofs_insert_parties" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'delivery-proofs'
    AND public.is_order_party(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "delivery_proofs_update_parties" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'delivery-proofs'
    AND public.is_order_party(auth.uid(), ((storage.foldername(name))[1])::uuid)
  )
  WITH CHECK (
    bucket_id = 'delivery-proofs'
    AND public.is_order_party(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "delivery_proofs_delete_parties" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'delivery-proofs'
    AND public.is_order_party(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );
