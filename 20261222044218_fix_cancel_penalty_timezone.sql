/*
# Fix cancellation penalty timezone (IST booking slots)

1. Changed tables/functions
- `cancel_booking_rpc`: booking date + time are entered as Indian wall-clock time (IST), but the
  previous comparison used the database's UTC clock, shifting the 2-hour penalty window by 5h 30m.
  The slot timestamp is now interpreted as Asia/Kolkata time before comparing with now().

2. Security
- No policy changes; same EXECUTE grants as before.
*/

CREATE OR REPLACE FUNCTION public.cancel_booking_rpc(p_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_restaurant public.restaurants%ROWTYPE;
  v_slot timestamptz;
  v_minutes_left integer;
  v_penalty integer := 0;
  v_balance integer;
BEGIN
  SELECT * INTO v_booking FROM public.bookings
  WHERE id = p_booking_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.status NOT IN ('PENDING_CONFIRMATION', 'CONFIRMED') THEN
    RAISE EXCEPTION 'Only pending or confirmed bookings can be cancelled';
  END IF;

  SELECT * INTO v_restaurant FROM public.restaurants WHERE id = v_booking.restaurant_id;

  -- Booking date + time were entered as IST wall-clock; interpret them as Asia/Kolkata
  v_slot := (v_booking.booking_date + v_booking.booking_time) AT TIME ZONE 'Asia/Kolkata';
  v_minutes_left := EXTRACT(epoch FROM (v_slot - now())) / 60;

  IF v_minutes_left <= 120 AND v_minutes_left > 60 THEN
    v_penalty := 5;
  ELSIF v_minutes_left <= 60 AND v_minutes_left > 1 THEN
    v_penalty := 10;
  END IF;

  SELECT panda_balance INTO v_balance FROM public.profiles WHERE id = auth.uid();

  IF v_penalty > v_balance THEN
    RAISE EXCEPTION 'You need at least % Pandas to cancel this late, but your balance is %', v_penalty, v_balance;
  END IF;

  UPDATE public.profiles SET panda_balance = panda_balance - v_penalty WHERE id = auth.uid();

  IF v_penalty > 0 THEN
    INSERT INTO public.panda_transactions (user_id, amount, type, booking_id, description)
    VALUES (auth.uid(), -v_penalty, 'PENALTY', p_booking_id,
      'Late cancellation penalty for booking ' || v_booking.booking_code);
  END IF;

  UPDATE public.bookings SET status = 'CANCELLED' WHERE id = p_booking_id;

  IF v_restaurant.owner_id IS NOT NULL THEN
    PERFORM public.insert_notification(
      v_restaurant.owner_id,
      'Booking Cancelled',
      'Booking ' || v_booking.booking_code || ' was cancelled by the diner.',
      'BOOKING'
    );
  END IF;

  RETURN jsonb_build_object('penalty', v_penalty, 'status', 'CANCELLED');
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_booking_rpc(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_booking_rpc(uuid) TO authenticated;
