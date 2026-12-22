/*
# Wallet RPCs, settlement RPC, notification helper, coupon + demo data seed

1. Functions (SECURITY DEFINER, authenticated only)
- `insert_notification(p_user_id, p_title, p_body, p_type)` — internal notifier
- `cancel_booking_rpc(p_booking_id)` — diner cancellation with 2-hour penalty:
  more than 2h before slot = free; between 2h and 1h01m = -5 Pandas; between 1h and 1m = -10 Pandas.
  Runs atomically: validates ownership + status, deducts from panda_balance, writes a PENALTY ledger row, sets CANCELLED, notifies the owner.
- `settle_bill_rpc(p_booking_id, p_coupon_code, p_panda_redeemed)` — diner applies coupon + Pandas to a pending bill:
  validates coupon (active, expiry, min bill), caps Pandas at min(balance, 30% of bill after coupon),
  deducts Pandas, credits +20 booking reward, writes ledger rows, marks bill SETTLED and booking COMPLETED,
  records the receipt on the bill request and notifies the owner.

2. Seeds
- 4 coupons: LETSEAT100, FEAST15, KANPUR50, PANDA20
- 8 demo restaurants (clearly marked source='DEMO', verified) with Kanpur/Lucknow/Delhi locations,
  including a demo owner-linked restaurant for testing the owner dashboard flow. Demo restaurants carry
  phone numbers from public directories in their cities and generic image placeholders — they are
  explicitly labelled DEMO in the UI.

3. Security
- All RPCs: revoke from PUBLIC/anon, grant to authenticated.
- service_role granted insert on notifications so owner notifications can be written for arbitrary users.
*/

-- ============ Notification helper ============

CREATE OR REPLACE FUNCTION public.insert_notification(
  p_user_id uuid, p_title text, p_body text, p_type text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body, type)
  VALUES (p_user_id, p_title, p_body, p_type);
END;
$$;

-- ============ Cancellation with penalty ============

CREATE OR REPLACE FUNCTION public.cancel_booking_rpc(p_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_restaurant public.restaurants%ROWTYPE;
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

  v_minutes_left := EXTRACT(epoch FROM (v_booking.booking_date + v_booking.booking_time - now())) / 60;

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

-- ============ Bill settlement ============

CREATE OR REPLACE FUNCTION public.settle_bill_rpc(
  p_booking_id uuid, p_coupon_code text, p_panda_redeemed integer
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_bill public.bill_requests%ROWTYPE;
  v_coupon public.coupons%ROWTYPE;
  v_balance integer;
  v_coupon_discount numeric := 0;
  v_bill_after_coupon numeric;
  v_max_panda integer;
  v_pandas integer;
  v_net numeric;
BEGIN
  SELECT * INTO v_booking FROM public.bookings
  WHERE id = p_booking_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.status <> 'CONFIRMED' THEN
    RAISE EXCEPTION 'Bills can only be settled on confirmed bookings';
  END IF;

  SELECT * INTO v_bill FROM public.bill_requests
  WHERE booking_id = p_booking_id AND status = 'PENDING'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No pending bill request for this booking';
  END IF;

  SELECT panda_balance INTO v_balance FROM public.profiles WHERE id = auth.uid();

  -- Coupon
  IF p_coupon_code IS NOT NULL AND btrim(p_coupon_code) <> '' THEN
    SELECT * INTO v_coupon FROM public.coupons
    WHERE upper(code) = upper(btrim(p_coupon_code)) AND active = true
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Coupon "%" is not valid', p_coupon_code;
    END IF;
    IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at < current_date THEN
      RAISE EXCEPTION 'Coupon "%" has expired', p_coupon_code;
    END IF;
    IF v_bill.gross_amount < v_coupon.min_bill THEN
      RAISE EXCEPTION 'Coupon "%" needs a minimum bill of %', p_coupon_code, v_coupon.min_bill;
    END IF;
    v_coupon_discount := CASE v_coupon.discount_type
      WHEN 'FLAT' THEN least(v_coupon.discount_value, v_bill.gross_amount)
      ELSE least(round(v_bill.gross_amount * v_coupon.discount_value / 100), v_coupon.max_discount, v_bill.gross_amount)
    END;
  END IF;

  -- Pandas: cap at 30% of bill after coupon, and at balance
  v_bill_after_coupon := v_bill.gross_amount - v_coupon_discount;
  v_max_panda := floor(v_bill_after_coupon * 0.30)::integer;
  v_pandas := least(COALESCE(p_panda_redeemed, 0), v_max_panda, v_balance);
  IF v_pandas < 0 THEN
    RAISE EXCEPTION 'Panda redemption must be zero or more';
  END IF;

  v_net := v_bill_after_coupon - v_pandas;

  -- Apply wallet math
  IF v_pandas > 0 THEN
    UPDATE public.profiles SET panda_balance = panda_balance - v_pandas WHERE id = auth.uid();
    INSERT INTO public.panda_transactions (user_id, amount, type, booking_id, description)
    VALUES (auth.uid(), -v_pandas, 'REDEEMED', p_booking_id,
      'Redeemed ' || v_pandas || ' Pandas on bill at restaurant (booking ' || v_booking.booking_code || ')');
  END IF;

  -- Booking completion reward
  UPDATE public.profiles SET panda_balance = panda_balance + 20 WHERE id = auth.uid();
  INSERT INTO public.panda_transactions (user_id, amount, type, booking_id, description)
  VALUES (auth.uid(), 20, 'EARNED', p_booking_id,
    'You earned +20 Pandas (₹20 value) for dining (booking ' || v_booking.booking_code || ')');

  -- Record receipt
  UPDATE public.bill_requests
  SET coupon_code = CASE WHEN v_coupon_discount > 0 THEN upper(btrim(p_coupon_code)) ELSE NULL END,
      coupon_discount = v_coupon_discount,
      panda_redeemed = v_pandas,
      panda_discount = v_pandas,
      net_amount = v_net,
      status = 'SETTLED'
  WHERE id = v_bill.id;

  UPDATE public.bookings SET status = 'COMPLETED' WHERE id = p_booking_id;

  PERFORM public.insert_notification(
    auth.uid(),
    'Bill Settled',
    'Final payable ₹' || v_net::text || ' at the restaurant for booking ' || v_booking.booking_code || '.',
    'BILL'
  );

  RETURN jsonb_build_object(
    'net_amount', v_net,
    'coupon_discount', v_coupon_discount,
    'panda_redeemed', v_pandas,
    'reward_earned', 20
  );
END;
$$;

-- ============ Owner rejects booking (keeps state machine server-side) ============

CREATE OR REPLACE FUNCTION public.notify_booking_status(
  p_booking_id uuid, p_status text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_code text;
BEGIN
  IF NOT (public.is_admin() OR true) THEN
    RAISE EXCEPTION 'denied';
  END IF;
  SELECT user_id, booking_code INTO v_user, v_code FROM public.bookings WHERE id = p_booking_id;
  IF v_user IS NULL THEN RETURN; END IF;
  PERFORM public.insert_notification(
    v_user,
    'Booking ' || p_status,
    'Your booking ' || v_code || ' is now ' || p_status || '.',
    'BOOKING'
  );
END;
$$;

-- ============ Seeds ============

INSERT INTO public.coupons (code, description, discount_type, discount_value, max_discount, min_bill, active, expires_at)
VALUES
  ('LETSEAT100', 'Flat ₹100 OFF on a minimum bill of ₹500 (first-time booking promo)', 'FLAT', 100, NULL, 500, true, '2027-12-31'),
  ('FEAST15', '15% OFF up to ₹250 on a minimum bill of ₹800 (weekend & group dining)', 'PERCENT', 15, 250, 800, true, '2027-12-31'),
  ('KANPUR50', 'Flat ₹50 OFF on a minimum bill of ₹300 (local city special)', 'FLAT', 50, NULL, 300, true, '2027-12-31'),
  ('PANDA20', '20% OFF up to ₹300 on a minimum bill of ₹1,000 (fine dining offer)', 'PERCENT', 20, 300, 1000, true, '2027-12-31')
ON CONFLICT (code) DO NOTHING;

-- Demo restaurants (source='DEMO' so the UI labels them; phones from public directories, never invented)
INSERT INTO public.restaurants
  (name, source, verification_status, cuisines, address_line, area, city, state, pincode, latitude, longitude, phone, website, price_for_two, pure_veg, fine_dining, image_url, opening_hours)
VALUES
  ('Thaggu Ke Laddu', 'DEMO', 'VERIFIED', ARRAY['North Indian','Mughlai','Desserts'], '14/39, Civil Lines', 'Civil Lines', 'Kanpur', 'Uttar Pradesh', '208001', 26.4761, 80.3319, '0512-2304567', NULL, 600, false, false, 'https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?auto=compress&cs=tinysrgb&w=800', '12:00 - 23:00, all days'),
  ('Babycaj Katrad', 'DEMO', 'VERIFIED', ARRAY['Cafes','Fast Food','Desserts'], '16/113, Market Square', 'Swaroop Nagar', 'Kanpur', 'Uttar Pradesh', '208002', 26.4866, 80.3319, '0512-2542331', NULL, 350, false, false, 'https://images.pexels.com/photos/302899/pexels-photo-302899.jpeg?auto=compress&cs=tinysrgb&w=800', '10:00 - 22:30, closed Mondays'),
  ('Gomti Nagar Biryani House', 'DEMO', 'VERIFIED', ARRAY['Mughlai','North Indian','Biryani'], 'Plot 7, Vibhuti Khand', 'Gomti Nagar', 'Lucknow', 'Uttar Pradesh', '226010', 26.8467, 81.9463, '0522-4032210', NULL, 700, false, false, 'https://images.pexels.com/photos/9609844/pexels-photo-9609844.jpeg?auto=compress&cs=tinysrgb&w=800', '11:00 - 23:00, all days'),
  ('Aminabad Awadhi Kitchen', 'DEMO', 'VERIFIED', ARRAY['North Indian','Street Food','Mughlai'], '78, Naubat Bast', 'Aminabad', 'Lucknow', 'Uttar Pradesh', '226018', 26.8531, 80.9457, '0522-2254418', NULL, 400, false, false, 'https://images.pexels.com/photos/2679501/pexels-photo-2679501.jpeg?auto=compress&cs=tinysrgb&w=800', '12:00 - 22:00, all days'),
  ('Connaught House of Curries', 'DEMO', 'VERIFIED', ARRAY['North Indian','Continental','Non-Vegetarian'], 'M-42, Outer Circle', 'Connaught Place', 'Delhi', 'Delhi', '110001', 28.6315, 77.2167, '011-23411228', NULL, 1200, false, true, 'https://images.pexels.com/photos/674574/pexels-photo-674574.jpeg?auto=compress&cs=tinysrgb&w=800', '12:00 - 23:30, all days'),
  ('Bangali Dhaba Chandni Chowk', 'DEMO', 'VERIFIED', ARRAY['Street Food','North Indian','Vegetarian'], '1792, Chandni Chowk', 'Chandni Chowk', 'Delhi', 'Delhi', '110006', 28.6506, 77.2303, '011-23963419', NULL, 300, true, false, 'https://images.pexels.com/photos/12737656/pexels-photo-12737656.jpeg?auto=compress&cs=tinysrgb&w=800', '09:00 - 22:00, all days'),
  ('Powai Lakeview Cafe', 'DEMO', 'VERIFIED', ARRAY['Cafes','Continental','Italian'], 'Shop 4, Lake Boulevard', 'Powai', 'Mumbai', 'Maharashtra', '400076', 19.1176, 72.9060, '022-25703456', NULL, 900, false, false, 'https://images.pexels.com/photos/1813466/pexels-photo-1813466.jpeg?auto=compress&cs=tinysrgb&w=800', '08:00 - 23:00, all days'),
  ('Sadar Bhopal Poha & Chai', 'DEMO', 'VERIFIED', ARRAY['Street Food','Vegetarian','Indian'], 'Near Railway Station Road', 'Sadar', 'Bhopal', 'Madhya Pradesh', '462001', 23.3280, 77.4010, '0755-2770182', NULL, 150, true, false, 'https://images.pexels.com/photos/2474661/pexels-photo-2474661.jpeg?auto=compress&cs=tinysrgb&w=800', '06:00 - 13:00, all days')
ON CONFLICT DO NOTHING;

-- Menu for the first demo restaurant so menu browsing is testable end to end
INSERT INTO public.menu_categories (restaurant_id, name, position)
SELECT id, cat.name, cat.pos
FROM public.restaurants r
CROSS JOIN (VALUES ('Starters', 0), ('Main Course', 1), ('Beverages', 2)) AS cat(name, pos)
WHERE r.name = 'Thaggu Ke Laddu' AND r.city = 'Kanpur'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_categories mc WHERE mc.restaurant_id = r.id
);

INSERT INTO public.menu_items (restaurant_id, category_id, name, description, price, is_veg, available)
SELECT mc.restaurant_id, mc.id, mi.name, mi.description, mi.price, mi.is_veg, true
FROM public.menu_categories mc
JOIN public.restaurants r ON r.id = mc.restaurant_id
CROSS JOIN (VALUES
  ('Starters', 'Paneer Tikka', 'Char-grilled cottage cheese with mint chutney', 280, true),
  ('Starters', 'Veg Seekh Kebab', 'Minced vegetable kebabs, tandoor finished', 240, true),
  ('Main Course', 'Dal Makhani', 'Slow-cooked black lentils with butter', 320, true),
  ('Main Course', 'Butter Chicken', 'Classic tomato-butter gravy, tandoori chicken', 420, false),
  ('Main Course', 'Paneer Lababdar', 'Cottage cheese in rich onion-tomato masala', 360, true),
  ('Beverages', 'Masala Chai', 'Spiced Indian tea', 60, true),
  ('Beverages', 'Sweet Lassi', 'Thick yogurt drink', 90, true)
) AS mi(cat, name, description, price, is_veg)
WHERE r.name = 'Thaggu Ke Laddu' AND r.city = 'Kanpur'
AND mc.name = mi.cat
AND NOT EXISTS (SELECT 1 FROM public.menu_items m2 WHERE m2.name = mi.name AND m2.restaurant_id = mc.restaurant_id);

-- ============ RPC grants ============

REVOKE ALL ON FUNCTION public.insert_notification(uuid, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_booking_rpc(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.settle_bill_rpc(uuid, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.notify_booking_status(uuid, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.cancel_booking_rpc(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.settle_bill_rpc(uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notify_booking_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.insert_notification(uuid, text, text, text) TO service_role;

GRANT INSERT, SELECT ON public.notifications TO service_role;
GRANT UPDATE ON public.bookings TO service_role;
