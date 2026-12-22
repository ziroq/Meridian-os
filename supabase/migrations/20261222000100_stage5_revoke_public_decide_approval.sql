-- Applied to live project csprkdsiqbgvcuuiezsb.
-- Removes signed-in access to the legacy approval function.
revoke execute on function public.decide_approval(uuid, text, text) from public, anon, authenticated;
