/*
# Allow owner accounts to claim a demo restaurant (testing end-to-end flow)

1. New function
- `claim_demo_restaurant(p_restaurant_id)` — attaches the caller as owner of a DEMO restaurant that
  has no owner yet (owner_id IS NULL AND source = 'DEMO'). Only users whose profile role is OWNER or
  ADMIN may claim. This makes the owner reservation/billing queue testable against demo listings.

2. Security
- SECURITY DEFINER; revoked from PUBLIC/anon; granted to authenticated.
- Only flips owner_id on unclaimed demo rows; verified/owner listings are untouched.
*/

CREATE OR REPLACE FUNCTION public.claim_demo_restaurant(p_restaurant_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_role text;
  v_updated integer;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
  IF v_role NOT IN ('OWNER', 'ADMIN') THEN
    RAISE EXCEPTION 'Only restaurant owner accounts can claim a demo restaurant';
  END IF;

  UPDATE public.restaurants
  SET owner_id = auth.uid()
  WHERE id = p_restaurant_id AND source = 'DEMO' AND owner_id IS NULL;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 0 THEN
    RAISE EXCEPTION 'This restaurant is not claimable (it may already have an owner).';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_demo_restaurant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_demo_restaurant(uuid) TO authenticated;
