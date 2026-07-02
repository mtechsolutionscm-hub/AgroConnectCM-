
REVOKE ALL ON FUNCTION public.is_coop_member(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_access_wallet(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_wallet_tx() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.provision_user_wallets() FROM PUBLIC, anon, authenticated;
