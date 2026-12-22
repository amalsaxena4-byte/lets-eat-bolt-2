/*
# LET'S EAT — Core schema, RLS, and helper functions (tables first)

1. New Tables
- `profiles` — user profile: username (unique), phone, role (USER | OWNER | ADMIN), panda_balance (1 Panda = Rs 1)
- `addresses` — saved Indian addresses
- `restaurants` — listings with verification status, cuisines, address, coords, phone, website, price for two, hours, booking toggle, rating aggregates
- `restaurant_photos`, `menu_categories`, `menu_items` — photos and digital menu
- `bookings` — seat reservations with booking_code (LE-YYYY-NNNNN), payment_mode PAY_AT_RESTAURANT
- `bill_requests` — owner-sent gross bill plus applied discounts and final net amount
- `coupons` — promo codes
- `panda_transactions` — earn / redeem / penalty ledger
- `reviews` + `review_reports`, `favourites`, `notifications`, `place_cache`

2. Helper Functions (SECURITY DEFINER, created after tables)
- `is_admin()`, `is_owner_of(restaurant_id)`

3. Triggers
- `handle_new_user()` — first ever profile becomes ADMIN (bootstrap); others get metadata role, panda_balance 0
- `refresh_restaurant_rating()` — keeps restaurant rating_avg / review_count in sync

4. Security
- RLS enabled on every table with owner-scoped policies; role + panda_balance not client-writable; explicit grants.
*/

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT auth.uid(),
  username text UNIQUE NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'USER' CHECK (role IN ('USER','OWNER','ADMIN')),
  panda_balance integer NOT NULL DEFAULT 0 CHECK (panda_balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  full_name text NOT NULL,
  house text NOT NULL,
  street text NOT NULL,
  landmark text,
  city text NOT NULL,
  state text NOT NULL,
  pincode text NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  latitude double precision,
  longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.profiles(id),
  name text NOT NULL,
  source text NOT NULL DEFAULT 'OWNER' CHECK (source IN ('OWNER','DEMO')),
  verification_status text NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING','VERIFIED','REJECTED')),
  cuisines text[] NOT NULL DEFAULT '{}',
  address_line text,
  area text,
  city text,
  state text,
  pincode text,
  latitude double precision,
  longitude double precision,
  phone text,
  website text,
  price_for_two integer,
  pure_veg boolean NOT NULL DEFAULT false,
  fine_dining boolean NOT NULL DEFAULT false,
  booking_enabled boolean NOT NULL DEFAULT true,
  image_url text,
  opening_hours text,
  rating_avg numeric(3,2) NOT NULL DEFAULT 0,
  review_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.restaurant_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.menu_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  price numeric NOT NULL CHECK (price >= 0),
  is_veg boolean NOT NULL DEFAULT true,
  available boolean NOT NULL DEFAULT true,
  image_url text
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code text UNIQUE NOT NULL DEFAULT 'LE-' || to_char(now(),'YYYY') || '-' || lpad((floor(random()*100000)::int)::text, 5, '0'),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PENDING_CONFIRMATION' CHECK (status IN ('PENDING_CONFIRMATION','CONFIRMED','REJECTED','CANCELLED','COMPLETED')),
  booking_date date NOT NULL,
  booking_time time NOT NULL,
  guests integer NOT NULL CHECK (guests >= 1 AND guests <= 40),
  table_preference text NOT NULL DEFAULT 'No Preference',
  special_requests text,
  payment_mode text NOT NULL DEFAULT 'PAY_AT_RESTAURANT',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bill_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  gross_amount numeric NOT NULL CHECK (gross_amount > 0),
  coupon_code text,
  coupon_discount numeric NOT NULL DEFAULT 0,
  panda_redeemed integer NOT NULL DEFAULT 0,
  panda_discount numeric NOT NULL DEFAULT 0,
  net_amount numeric,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SETTLED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('FLAT','PERCENT')),
  discount_value numeric NOT NULL,
  max_discount numeric,
  min_bill numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  expires_at date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.panda_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  type text NOT NULL CHECK (type IN ('EARNED','REDEEMED','PENALTY')),
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  photo_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, restaurant_id)
);

CREATE TABLE IF NOT EXISTS public.review_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  reported_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.favourites (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, restaurant_id)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  type text NOT NULL DEFAULT 'GENERAL',
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.place_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Indexes ============

CREATE INDEX IF NOT EXISTS idx_restaurants_city ON public.restaurants (city);
CREATE INDEX IF NOT EXISTS idx_restaurants_pincode ON public.restaurants (pincode);
CREATE INDEX IF NOT EXISTS idx_restaurants_owner ON public.restaurants (owner_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON public.menu_items (category_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON public.bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_restaurant ON public.bookings (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_reviews_restaurant ON public.reviews (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications (user_id);

-- ============ Helper functions ============

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'ADMIN');
$$;

CREATE OR REPLACE FUNCTION public.is_owner_of(p_restaurant_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.restaurants
    WHERE id = p_restaurant_id AND owner_id = auth.uid()
  );
$$;

-- ============ Auth trigger ============

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  user_count integer;
BEGIN
  SELECT count(*) INTO user_count FROM public.profiles;
  INSERT INTO public.profiles (id, username, phone, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'phone',
    CASE
      WHEN user_count = 0 THEN 'ADMIN'
      ELSE COALESCE(NEW.raw_user_meta_data->>'role', 'USER')
    END
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ Rating aggregates trigger ============

CREATE OR REPLACE FUNCTION public.refresh_restaurant_rating()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  rid uuid;
BEGIN
  rid := COALESCE(NEW.restaurant_id, OLD.restaurant_id);
  UPDATE public.restaurants r
  SET rating_avg = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM public.reviews WHERE restaurant_id = rid), 0),
      review_count = (SELECT count(*) FROM public.reviews WHERE restaurant_id = rid)
  WHERE r.id = rid;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS reviews_refresh_rating ON public.reviews;
CREATE TRIGGER reviews_refresh_rating
AFTER INSERT OR UPDATE OR DELETE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.refresh_restaurant_rating();

-- ============ RLS ============

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.panda_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favourites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_cache ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE
TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- addresses
DROP POLICY IF EXISTS "addresses_select_own" ON public.addresses;
CREATE POLICY "addresses_select_own" ON public.addresses FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "addresses_insert_own" ON public.addresses;
CREATE POLICY "addresses_insert_own" ON public.addresses FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "addresses_update_own" ON public.addresses;
CREATE POLICY "addresses_update_own" ON public.addresses FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "addresses_delete_own" ON public.addresses;
CREATE POLICY "addresses_delete_own" ON public.addresses FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- restaurants
DROP POLICY IF EXISTS "restaurants_select" ON public.restaurants;
CREATE POLICY "restaurants_select" ON public.restaurants FOR SELECT
TO authenticated USING (
  verification_status = 'VERIFIED' OR source = 'DEMO' OR owner_id = auth.uid() OR public.is_admin()
);
DROP POLICY IF EXISTS "restaurants_insert_own" ON public.restaurants;
CREATE POLICY "restaurants_insert_own" ON public.restaurants FOR INSERT
TO authenticated WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "restaurants_update_own" ON public.restaurants;
CREATE POLICY "restaurants_update_own" ON public.restaurants FOR UPDATE
TO authenticated USING (owner_id = auth.uid() OR public.is_admin())
WITH CHECK (owner_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "restaurants_delete_admin" ON public.restaurants;
CREATE POLICY "restaurants_delete_admin" ON public.restaurants FOR DELETE
TO authenticated USING (public.is_admin());

-- restaurant_photos / menu
DROP POLICY IF EXISTS "photos_select" ON public.restaurant_photos;
CREATE POLICY "photos_select" ON public.restaurant_photos FOR SELECT
TO authenticated USING (true);
DROP POLICY IF EXISTS "photos_write_own" ON public.restaurant_photos;
CREATE POLICY "photos_write_own" ON public.restaurant_photos FOR INSERT
TO authenticated WITH CHECK (public.is_owner_of(restaurant_id));
DROP POLICY IF EXISTS "photos_delete_own" ON public.restaurant_photos;
CREATE POLICY "photos_delete_own" ON public.restaurant_photos FOR DELETE
TO authenticated USING (public.is_owner_of(restaurant_id));

DROP POLICY IF EXISTS "menu_categories_select" ON public.menu_categories;
CREATE POLICY "menu_categories_select" ON public.menu_categories FOR SELECT
TO authenticated USING (true);
DROP POLICY IF EXISTS "menu_categories_write_own" ON public.menu_categories;
CREATE POLICY "menu_categories_write_own" ON public.menu_categories FOR INSERT
TO authenticated WITH CHECK (public.is_owner_of(restaurant_id));
DROP POLICY IF EXISTS "menu_categories_update_own" ON public.menu_categories;
CREATE POLICY "menu_categories_update_own" ON public.menu_categories FOR UPDATE
TO authenticated USING (public.is_owner_of(restaurant_id));
DROP POLICY IF EXISTS "menu_categories_delete_own" ON public.menu_categories;
CREATE POLICY "menu_categories_delete_own" ON public.menu_categories FOR DELETE
TO authenticated USING (public.is_owner_of(restaurant_id));

DROP POLICY IF EXISTS "menu_items_select" ON public.menu_items;
CREATE POLICY "menu_items_select" ON public.menu_items FOR SELECT
TO authenticated USING (true);
DROP POLICY IF EXISTS "menu_items_write_own" ON public.menu_items;
CREATE POLICY "menu_items_write_own" ON public.menu_items FOR INSERT
TO authenticated WITH CHECK (public.is_owner_of(restaurant_id));
DROP POLICY IF EXISTS "menu_items_update_own" ON public.menu_items;
CREATE POLICY "menu_items_update_own" ON public.menu_items FOR UPDATE
TO authenticated USING (public.is_owner_of(restaurant_id));
DROP POLICY IF EXISTS "menu_items_delete_own" ON public.menu_items;
CREATE POLICY "menu_items_delete_own" ON public.menu_items FOR DELETE
TO authenticated USING (public.is_owner_of(restaurant_id));

-- bookings
DROP POLICY IF EXISTS "bookings_select" ON public.bookings;
CREATE POLICY "bookings_select" ON public.bookings FOR SELECT
TO authenticated USING (
  user_id = auth.uid() OR public.is_owner_of(restaurant_id) OR public.is_admin()
);
DROP POLICY IF EXISTS "bookings_insert_own" ON public.bookings;
CREATE POLICY "bookings_insert_own" ON public.bookings FOR INSERT
TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "bookings_update_owner" ON public.bookings;
CREATE POLICY "bookings_update_owner" ON public.bookings FOR UPDATE
TO authenticated USING (
  public.is_owner_of(restaurant_id) OR public.is_admin()
) WITH CHECK (public.is_owner_of(restaurant_id) OR public.is_admin());

-- bill_requests
DROP POLICY IF EXISTS "bill_requests_select" ON public.bill_requests;
CREATE POLICY "bill_requests_select" ON public.bill_requests FOR SELECT
TO authenticated USING (
  public.is_owner_of(restaurant_id) OR public.is_admin() OR EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.id = bill_requests.booking_id AND b.user_id = auth.uid()
  )
);
DROP POLICY IF EXISTS "bill_requests_insert_owner" ON public.bill_requests;
CREATE POLICY "bill_requests_insert_owner" ON public.bill_requests FOR INSERT
TO authenticated WITH CHECK (public.is_owner_of(restaurant_id));
DROP POLICY IF EXISTS "bill_requests_update_owner" ON public.bill_requests;
CREATE POLICY "bill_requests_update_owner" ON public.bill_requests FOR UPDATE
TO authenticated USING (public.is_owner_of(restaurant_id) OR public.is_admin());

-- coupons
DROP POLICY IF EXISTS "coupons_select" ON public.coupons;
CREATE POLICY "coupons_select" ON public.coupons FOR SELECT
TO authenticated USING (true);
DROP POLICY IF EXISTS "coupons_write_admin" ON public.coupons;
CREATE POLICY "coupons_write_admin" ON public.coupons FOR INSERT
TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "coupons_update_admin" ON public.coupons;
CREATE POLICY "coupons_update_admin" ON public.coupons FOR UPDATE
TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "coupons_delete_admin" ON public.coupons;
CREATE POLICY "coupons_delete_admin" ON public.coupons FOR DELETE
TO authenticated USING (public.is_admin());

-- panda ledger
DROP POLICY IF EXISTS "panda_tx_select_own" ON public.panda_transactions;
CREATE POLICY "panda_tx_select_own" ON public.panda_transactions FOR SELECT
TO authenticated USING (auth.uid() = user_id);

-- reviews
DROP POLICY IF EXISTS "reviews_select" ON public.reviews;
CREATE POLICY "reviews_select" ON public.reviews FOR SELECT
TO authenticated USING (true);
DROP POLICY IF EXISTS "reviews_insert_own" ON public.reviews;
CREATE POLICY "reviews_insert_own" ON public.reviews FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "reviews_update_own" ON public.reviews;
CREATE POLICY "reviews_update_own" ON public.reviews FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "reviews_delete_own" ON public.reviews;
CREATE POLICY "reviews_delete_own" ON public.reviews FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- review_reports
DROP POLICY IF EXISTS "reports_insert_own" ON public.review_reports;
CREATE POLICY "reports_insert_own" ON public.review_reports FOR INSERT
TO authenticated WITH CHECK (auth.uid() = reported_by);
DROP POLICY IF EXISTS "reports_select_admin" ON public.review_reports;
CREATE POLICY "reports_select_admin" ON public.review_reports FOR SELECT
TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "reports_update_admin" ON public.review_reports;
CREATE POLICY "reports_update_admin" ON public.review_reports FOR UPDATE
TO authenticated USING (public.is_admin());

-- favourites
DROP POLICY IF EXISTS "favourites_select_own" ON public.favourites;
CREATE POLICY "favourites_select_own" ON public.favourites FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "favourites_insert_own" ON public.favourites;
CREATE POLICY "favourites_insert_own" ON public.favourites FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "favourites_delete_own" ON public.favourites;
CREATE POLICY "favourites_delete_own" ON public.favourites FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- notifications
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- place_cache
DROP POLICY IF EXISTS "place_cache_deny" ON public.place_cache;
CREATE POLICY "place_cache_deny" ON public.place_cache FOR SELECT
TO authenticated USING (false);

-- ============ Grants ============

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (username, phone) ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.addresses TO authenticated;

GRANT SELECT ON public.restaurants TO authenticated;
GRANT INSERT, UPDATE ON public.restaurants TO authenticated;
GRANT SELECT ON public.restaurant_photos TO authenticated;
GRANT INSERT, DELETE ON public.restaurant_photos TO authenticated;
GRANT SELECT ON public.menu_categories, public.menu_items TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.menu_categories, public.menu_items TO authenticated;

GRANT SELECT, INSERT ON public.bookings TO authenticated;
GRANT SELECT ON public.bill_requests TO authenticated;
GRANT SELECT ON public.coupons TO authenticated;
GRANT SELECT ON public.panda_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT INSERT ON public.review_reports TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.favourites TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;

REVOKE ALL ON public.place_cache FROM PUBLIC, authenticated, anon;
GRANT SELECT, INSERT, UPDATE ON public.place_cache TO service_role;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_owner_of(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_owner_of(uuid) TO authenticated;
