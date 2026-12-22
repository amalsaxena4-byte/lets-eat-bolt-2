/*
# Booking notification RPC (diner -> owner) and owner promotion RPC

1. Functions
- `notify_new_booking(p_booking_id)` — called by the diner after inserting a seat reservation;
  sends an in-app notification to the restaurant owner (when one exists).
- `promote_to_owner()` — upgrades the caller's role from USER to OWNER after they register a
  restaurant. Cannot be used to become ADMIN, and does nothing for existing OWNER/ADMIN.

2. Security
- SECURITY DEFINER, revoked from PUBLIC/anon, granted to authenticated only.
*/

CREATE OR REPLACE FUNCTION public.notify_new_booking(p_booking_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_code text;
  v_user uuid;
BEGIN
  SELECT b.booking_code, b.user_id, r.owner_id
  INTO v_code, v_user, v_owner
  FROM public.bookings b
  JOIN public.restaurants r ON r.id = b.restaurant_id
  WHERE b.id = p_booking_id;

  IF v_owner IS NOT NULL THEN
    PERFORM public.insert_notification(
      v_owner,
      'New Seat Reservation',
      'Booking ' || v_code || ' is pending confirmation. Accept or reject it in your dashboard.',
      'BOOKING'
    );
  END IF;

  PERFORM public.insert_notification(
    v_user,
    'Booking Submitted',
    'Your booking ' || v_code || ' was sent. Status: Pending Confirmation.',
    'BOOKING'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.promote_to_owner()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET role = 'OWNER'
  WHERE id = auth.uid() AND role = 'USER';
END;
$$;

REVOKE ALL ON FUNCTION public.notify_new_booking(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notify_new_booking(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.promote_to_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_to_owner() TO authenticated;
