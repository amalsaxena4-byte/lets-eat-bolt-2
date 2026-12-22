import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarCheck, Heart, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useLocationContext } from '@/context/LocationContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { RestaurantCard, toggleFavourite } from '@/components/RestaurantCard';
import { EmptyState } from '@/components/ui/Shared';
import { CUISINES } from '@/lib/constants';
import type { Restaurant } from '@/lib/types';

export function useFavourites() {
  const { profile } = useAuth();
  const [favs, setFavs] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    if (!profile) { setFavs(new Set()); return; }
    const { data } = await supabase.from('favourites').select('restaurant_id').eq('user_id', profile.id);
    setFavs(new Set((data ?? []).map((d: { restaurant_id: string }) => d.restaurant_id)));
  }, [profile]);

  useEffect(() => { void refresh(); }, [refresh]);

  const toggle = useCallback(async (r: Restaurant) => {
    if (!profile) return;
    const isFav = favs.has(r.id);
    setFavs((prev) => {
      const next = new Set(prev);
      if (isFav) next.delete(r.id); else next.add(r.id);
      return next;
    });
    await toggleFavourite(profile.id, r.id, isFav);
  }, [profile, favs]);

  return { favs, toggle, refresh };
}

export function Section({ title, children, action }: {
  title: string; children: React.ReactNode; action?: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold text-charcoal">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function RestaurantGrid({ items, favs, onToggleFav }: {
  items: Restaurant[]; favs: Set<string>; onToggleFav: (r: Restaurant) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Search size={32} />}
        title="No restaurants here yet"
        subtitle="Restaurants for this section will appear as owners list them or once a Google Places key is connected."
      />
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((r) => (
        <RestaurantCard key={r.id} restaurant={r} isFav={favs.has(r.id)} onToggleFav={onToggleFav} />
      ))}
    </div>
  );
}

export default function HomeScreen() {
  const { location } = useLocationContext();
  const { profile } = useAuth();
  const { favs, toggle } = useFavourites();
  const navigate = useNavigate();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      const { data } = await supabase
        .from('restaurants').select('*')
        .or('verification_status.eq.VERIFIED,source.eq.DEMO')
        .order('rating_avg', { ascending: false })
        .limit(60);
      setRestaurants((data as Restaurant[]) ?? []);
      setLoading(false);
    })();
  }, []);

  function filterSection(fn: (r: Restaurant, i: number) => boolean, max = 6) {
    return restaurants.filter(fn).slice(0, max);
  }

  const cityMatch = location?.city?.toLowerCase().split(' ')[0] ?? '';
  const nearYou = location
    ? filterSection((r) =>
        !!(r.city?.toLowerCase().includes(cityMatch) ||
        (location.pincode && r.pincode === location.pincode)))
    : [];
  const popular = filterSection((r) => r.review_count > 0 || r.rating_avg >= 4, 6);
  const topRated = filterSection((r) => r.rating_avg >= 4).sort((a, b) => b.rating_avg - a.rating_avg);
  const budget = filterSection((r) => (r.price_for_two ?? 0) > 0 && (r.price_for_two ?? 0) <= 500);
  const fineDining = filterSection((r) => r.fine_dining);
  const newlyAdded = [...restaurants]
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
  const cafes = filterSection((r) => r.cuisines.includes('Cafes'));
  const inCity = filterSection((r) => !!r.city?.toLowerCase().includes(cityMatch), 12);

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 md:pb-12">
        <div className="rounded-3xl bg-forest px-6 py-10 text-center text-white shadow-card sm:px-10">
          <h1 className="text-2xl font-extrabold sm:text-3xl">
            {location ? `Discover great food in ${location.city}` : 'Discover Restaurants. Explore Menus. Book Seats.'}
          </h1>
          <p className="mt-2 text-sm text-forest-100">
            100% free seat reservations • Pay at restaurant • Earn +20 Pandas every visit
          </p>
          <form
            onSubmit={(e) => { e.preventDefault(); navigate(`/search?q=${encodeURIComponent(query)}`); }}
            className="mx-auto mt-6 flex max-w-xl gap-2"
          >
            <input
              value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restaurants, cuisines, dishes, or PIN code..."
              className="w-full rounded-xl border-0 bg-white/95 px-4 py-3 text-sm text-charcoal placeholder:text-stone-400 focus:outline-none"
            />
            <button className="rounded-xl bg-tomato px-5 py-3 text-sm font-bold hover:bg-tomato-dark">
              Search
            </button>
          </form>
        </div>

        <Section title="Explore Categories">
          <div className="flex gap-2 overflow-x-auto pb-2">
            {CUISINES.map((c) => (
              <Link
                key={c} to={`/search?cuisine=${encodeURIComponent(c)}`}
                className="shrink-0 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-700 shadow-sm transition hover:border-tomato hover:text-tomato"
              >
                {c}
              </Link>
            ))}
          </div>
        </Section>

        {loading ? (
          <p className="mt-10 text-center text-sm text-stone-500">Finding restaurants…</p>
        ) : restaurants.length === 0 ? (
          <EmptyState
            icon={<Search size={32} />}
            title="No restaurants yet"
            subtitle="Demo listings and owner-submitted restaurants will appear here. Restaurant owners can register from the Owner Dashboard."
          />
        ) : (
          <>
            {location && (
              <Section title="Restaurants Near You">
                <RestaurantGrid items={nearYou} favs={favs} onToggleFav={toggle} />
              </Section>
            )}
            <Section title="Popular Restaurants">
              <RestaurantGrid items={popular} favs={favs} onToggleFav={toggle} />
            </Section>
            {topRated.length > 0 && (
              <Section title="Top Rated Restaurants">
                <RestaurantGrid items={topRated} favs={favs} onToggleFav={toggle} />
              </Section>
            )}
            {budget.length > 0 && (
              <Section title="Best Budget Restaurants">
                <RestaurantGrid items={budget} favs={favs} onToggleFav={toggle} />
              </Section>
            )}
            {fineDining.length > 0 && (
              <Section title="Fine Dining">
                <RestaurantGrid items={fineDining} favs={favs} onToggleFav={toggle} />
              </Section>
            )}
            <Section title="Newly Added Restaurants">
              <RestaurantGrid items={newlyAdded} favs={favs} onToggleFav={toggle} />
            </Section>
            {cafes.length > 0 && (
              <Section title="Popular Cafes">
                <RestaurantGrid items={cafes} favs={favs} onToggleFav={toggle} />
              </Section>
            )}
            {location && inCity.length > 0 && (
              <Section title={`Restaurants in ${location.city}`}>
                <RestaurantGrid items={inCity} favs={favs} onToggleFav={toggle} />
              </Section>
            )}
          </>
        )}
        {!profile && (
          <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-gold/40 bg-gold-50 p-6 text-center">
            <p className="font-bold text-charcoal">New to LET&apos;S EAT?</p>
            <p className="max-w-md text-sm text-stone-600">
              Create a free account to book seats, earn Pandas and save your favourite restaurants.
            </p>
            <div className="flex gap-2">
              <Link to="/auth" className="rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-dark">
                Create Account
              </Link>
              <Link to="/bookings" className="flex items-center gap-1.5 rounded-xl border border-forest px-5 py-2.5 text-sm font-semibold text-forest hover:bg-forest-50">
                <CalendarCheck size={16} /> My Bookings
              </Link>
            </div>
          </div>
        )}
      </main>
      <BottomNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      <FavHint />
    </div>
  );
}

function FavHint() {
  return (
    <Link
      to="/favourites"
      className="fixed right-4 top-20 z-30 hidden rounded-full bg-white p-3 shadow-card-hover md:block"
      title="Favourites"
    >
      <Heart size={18} className="text-tomato" />
    </Link>
  );
}
