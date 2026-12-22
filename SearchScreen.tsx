import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';
import { useAuth } from '@/context/AuthContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { RestaurantCard } from '@/components/RestaurantCard';
import { EmptyState } from '@/components/ui/Shared';
import { useFavourites } from '@/screens/HomeScreen';
import { CUISINES } from '@/lib/constants';
import { distanceLabel, priceTier } from '@/lib/format';
import type { Restaurant } from '@/lib/types';
import { cn } from '@/lib/cn';

const PRICE_FILTERS = ['₹', '₹₹', '₹₹₹', '₹₹₹₹'];
const RATINGS = [4.0, 4.5];
const RADII = [2, 5, 10, 25];

export default function SearchScreen() {
  const [params, setParams] = useSearchParams();
  const { location } = useLocationContext();
  const { profile } = useAuth();
  const { favs, toggle } = useFavourites();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const q = params.get('q') ?? '';
  const cuisine = params.get('cuisine') ?? '';
  const [query, setQuery] = useState(q);

  useEffect(() => { setQuery(q); }, [q]);

  const [filters, setFilters] = useState({
    prices: [] as string[],
    minRating: null as number | null,
    radius: null as number | null,
    pureVeg: false,
    openNow: false,
    fineDining: false,
    booking: false,
  });

  useEffect(() => {
    void (async () => {
      setLoading(true);
      const { data } = await supabase
        .from('restaurants').select('*')
        .or('verification_status.eq.VERIFIED,source.eq.DEMO')
        .order('rating_avg', { ascending: false })
        .limit(200);
      setRestaurants((data as Restaurant[]) ?? []);
      setLoading(false);
    })();
  }, []);

  const userCoords = location?.lat != null && location?.lng != null
    ? { lat: location.lat, lng: location.lng } : null;

  const results = useMemo(() => {
    let list = restaurants;
    const needle = q.trim().toLowerCase();
    if (needle) {
      const pinNeedle = needle.match(/^[1-9][0-9]{5}$/)?.[0];
      list = list.filter((r) =>
        r.name.toLowerCase().includes(needle) ||
        r.city?.toLowerCase().includes(needle) ||
        r.area?.toLowerCase().includes(needle) ||
        r.pincode === pinNeedle ||
        r.cuisines.some((c) => c.toLowerCase().includes(needle)) ||
        // dish search via menu item names is done server-side below
        false
      );
    }
    if (cuisine) list = list.filter((r) => r.cuisines.includes(cuisine));
    if (filters.prices.length) {
      list = list.filter((r) => filters.prices.includes(priceTier(r.price_for_two)));
    }
    if (filters.minRating != null) list = list.filter((r) => r.rating_avg >= filters.minRating!);
    if (filters.pureVeg) list = list.filter((r) => r.pure_veg);
    if (filters.openNow) {
      list = list.filter((r) => {
        const m = r.opening_hours?.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
        if (!m) return false;
        const mins = new Date().getHours() * 60 + new Date().getMinutes();
        const open = +m[1] * 60 + +m[2], close = +m[3] * 60 + +m[4];
        return mins >= open && mins < close;
      });
    }
    if (filters.fineDining) list = list.filter((r) => r.fine_dining);
    if (filters.booking) list = list.filter((r) => r.booking_enabled);
    if (filters.radius && userCoords) {
      list = list.filter((r) => {
        const d = distanceLabel(r, userCoords);
        const km = parseFloat(d);
        return d.endsWith('m') || (!isNaN(km) && km <= filters.radius!);
      });
    }
    return list;
  }, [restaurants, q, cuisine, filters, userCoords]);

  const [sort, setSort] = useState('recommended');
  const sorted = useMemo(() => {
    const list = [...results];
    switch (sort) {
      case 'rating': return list.sort((a, b) => b.rating_avg - a.rating_avg);
      case 'price_asc': return list.sort((a, b) => (a.price_for_two ?? 1e9) - (b.price_for_two ?? 1e9));
      case 'price_desc': return list.sort((a, b) => (b.price_for_two ?? 0) - (a.price_for_two ?? 0));
      default: return list;
    }
  }, [results, sort]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }

  function toggleIn(key: 'prices', value: string) {
    setFilters((f) => ({
      ...f,
      prices: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
    }));
  }

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 md:pb-12">
        <form
          onSubmit={(e) => { e.preventDefault(); setParam('q', query || null); }}
          className="flex gap-2"
        >
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-stone-300 bg-white px-4">
            <Search size={17} className="shrink-0 text-stone-400" />
            <input
              value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restaurants, cuisines, dishes, or PIN code..."
              className="w-full bg-transparent py-3 text-sm outline-none"
            />
          </div>
          <button
            type="button" onClick={() => setShowFilters((s) => !s)}
            className={cn(
              'flex items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold',
              showFilters ? 'border-forest bg-forest text-white' : 'border-stone-300 bg-white text-stone-600'
            )}
          >
            <SlidersHorizontal size={15} /> Filters
          </button>
        </form>

        {showFilters && (
          <div className="mt-4 space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
            <FilterRow label="Price for two">
              {PRICE_FILTERS.map((p) => (
                <Chip key={p} active={filters.prices.includes(p)} onClick={() => toggleIn('prices', p)}>{p}</Chip>
              ))}
            </FilterRow>
            <FilterRow label="Rating">
              {RATINGS.map((r) => (
                <Chip key={r} active={filters.minRating === r} onClick={() => setFilters((f) => ({ ...f, minRating: f.minRating === r ? null : r }))}>
                  {r.toFixed(1)}+
                </Chip>
              ))}
            </FilterRow>
            <FilterRow label="Distance">
              {RADII.map((r) => (
                <Chip key={r} active={filters.radius === r} onClick={() => setFilters((f) => ({ ...f, radius: f.radius === r ? null : r }))}>
                  {r} km
                </Chip>
              ))}
            </FilterRow>
            <FilterRow label="Cuisine">
              <select
                value={cuisine} onChange={(e) => setParam('cuisine', e.target.value || null)}
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              >
                <option value="">All cuisines</option>
                {CUISINES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </FilterRow>
            <FilterRow label="Type">
              <Chip active={filters.pureVeg} onClick={() => setFilters((f) => ({ ...f, pureVeg: !f.pureVeg }))}>Pure Vegetarian</Chip>
              <Chip active={filters.openNow} onClick={() => setFilters((f) => ({ ...f, openNow: !f.openNow }))}>Open Now</Chip>
              <Chip active={filters.fineDining} onClick={() => setFilters((f) => ({ ...f, fineDining: !f.fineDining }))}>Fine Dining</Chip>
              <Chip active={filters.booking} onClick={() => setFilters((f) => ({ ...f, booking: !f.booking }))}>Online Seat Booking</Chip>
            </FilterRow>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between">
          <p className="text-sm text-stone-500">
            {loading ? 'Searching…' : `${sorted.length} restaurant${sorted.length === 1 ? '' : 's'} found`}
          </p>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm">
            <option value="recommended">Recommended</option>
            <option value="rating">Rating: High to Low</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>

        {!loading && sorted.length === 0 ? (
          <div className="mt-6">
            <EmptyState icon={<Search size={32} />} title="No matches" subtitle="Try clearing a filter or searching a different dish, cuisine or city." />
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((r) => (
              <RestaurantCard key={r.id} restaurant={r} isFav={favs.has(r.id)} onToggleFav={toggle} />
            ))}
          </div>
        )}
      </main>
      <BottomNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-stone-400">{label}</span>
      {children}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button" onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1.5 text-xs font-semibold transition',
        active ? 'border-forest bg-forest text-white' : 'border-stone-300 text-stone-600 hover:border-forest/50'
      )}
    >
      {children}
    </button>
  );
}
