import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarCheck, ExternalLink, Globe, Heart, Loader2, MapPin,
  MessageSquarePlus, Phone, Star, Utensils,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useLocationContext } from '@/context/LocationContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { EmptyState, VegDot } from '@/components/ui/Shared';
import { BookingModal } from '@/components/BookingModal';
import { ReviewSection } from '@/components/ReviewSection';
import { useFavourites } from '@/screens/HomeScreen';
import { isOpenNow, priceTier } from '@/lib/format';
import type { MenuItem, MenuCategory, Restaurant } from '@/lib/types';
import { cn } from '@/lib/cn';

export default function RestaurantDetailScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { location } = useLocationContext();
  const { favs, toggle } = useFavourites();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<{ cats: MenuCategory[]; items: MenuItem[] } | null>(null);
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      const { data: r } = await supabase.from('restaurants').select('*').eq('id', id).maybeSingle();
      setRestaurant((r as Restaurant) ?? null);
      const { data: cats } = await supabase
        .from('menu_categories').select('*').eq('restaurant_id', id).order('position');
      const { data: items } = await supabase
        .from('menu_items').select('*').eq('restaurant_id', id).order('name');
      setMenu({ cats: (cats as MenuCategory[]) ?? [], items: (items as MenuItem[]) ?? [] });
      if (cats && cats.length) setActiveCat((cats[0] as MenuCategory).id);
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <div className="flex min-h-screen items-center justify-center text-stone-500"><Loader2 className="animate-spin" /></div>;
  if (!restaurant) {
    return (
      <div className="min-h-screen">
        <Header onOpenNotifications={() => setNotifOpen(true)} />
        <main className="mx-auto max-w-3xl px-4 py-16">
          <EmptyState icon={<Utensils size={32} />} title="Restaurant not found" subtitle="It may have been removed." />
          <div className="mt-6 text-center">
            <button onClick={() => navigate(-1)} className="text-sm font-semibold text-forest hover:underline">Go back</button>
          </div>
        </main>
      </div>
    );
  }

  const open = isOpenNow(restaurant.opening_hours);
  const isFav = favs.has(restaurant.id);
  const directionsUrl = restaurant.latitude && restaurant.longitude
    ? `https://www.google.com/maps/dir/?api=1&destination=${restaurant.latitude},${restaurant.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${restaurant.name} ${restaurant.address_line ?? ''} ${restaurant.city ?? ''}`)}`;

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 md:pb-12">
        <div className="overflow-hidden rounded-3xl bg-white shadow-card">
          <div className="relative h-56 bg-stone-100 sm:h-72">
            {restaurant.image_url && (
              <img src={restaurant.image_url} alt={restaurant.name} className="h-full w-full object-cover"
                onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-extrabold text-white sm:text-3xl">{restaurant.name}</h1>
                    {restaurant.source === 'DEMO' && (
                      <span className="rounded-full bg-yellow-50/95 px-2 py-0.5 text-[10px] font-bold text-yellow-800">DEMO LISTING</span>
                    )}
                    {restaurant.verification_status === 'VERIFIED' && restaurant.source === 'OWNER' && (
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">VERIFIED</span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-white/85">
                    {restaurant.cuisines.join(' • ')}
                    {restaurant.price_for_two ? ` · ₹${restaurant.price_for_two} for two (${priceTier(restaurant.price_for_two)})` : ''}
                  </p>
                </div>
                {profile && (
                  <button
                    onClick={() => toggle(restaurant)}
                    className={cn('rounded-full bg-white/95 p-3 shadow transition hover:scale-110', isFav ? 'text-tomato' : 'text-stone-400')}
                  >
                    <Heart size={18} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_320px]">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                {restaurant.rating_avg > 0 && (
                  <span className="flex items-center gap-1 rounded-lg bg-forest px-2.5 py-1 text-sm font-bold text-white">
                    <Star size={14} fill="currentColor" /> {Number(restaurant.rating_avg).toFixed(1)}
                    <span className="font-normal text-white/80">({restaurant.review_count})</span>
                  </span>
                )}
                {open !== null && (
                  <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', open ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-200 text-stone-600')}>
                    {open ? 'Open Now' : 'Closed'}
                  </span>
                )}
                {restaurant.pure_veg && <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">Pure Veg</span>}
                {restaurant.fine_dining && <span className="rounded-full bg-gold-50 px-2.5 py-1 text-xs font-bold text-gold-dark ring-1 ring-gold/50">Fine Dining</span>}
              </div>

              <div className="space-y-1 text-sm text-stone-600">
                <p className="flex items-start gap-2">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-tomato" />
                  {[restaurant.address_line, restaurant.area, restaurant.city, restaurant.state, restaurant.pincode].filter(Boolean).join(', ')}
                </p>
                {restaurant.opening_hours && (
                  <p className="text-stone-500">Hours: {restaurant.opening_hours}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                {restaurant.phone && (
                  <a href={`tel:${restaurant.phone}`} className="flex items-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-bold text-white hover:bg-forest-dark">
                    <Phone size={17} /> CALL RESTAURANT
                  </a>
                )}
                <a href={directionsUrl} target="_blank" rel="noreferrer"
                  className="flex items-center gap-2 rounded-xl bg-tomato px-5 py-3 text-sm font-bold text-white hover:bg-tomato-dark">
                  <MapPin size={17} /> GET DIRECTIONS
                </a>
                {restaurant.website && (
                  <a href={restaurant.website} target="_blank" rel="noreferrer"
                    className="flex items-center gap-2 rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700 hover:border-forest hover:text-forest">
                    <Globe size={17} /> Visit Website
                  </a>
                )}
              </div>

              {restaurant.booking_enabled ? (
                <button
                  onClick={() => profile ? setBookingOpen(true) : navigate('/auth')}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-tomato py-4 text-base font-extrabold text-white shadow-card transition hover:bg-tomato-dark sm:w-auto sm:px-10"
                >
                  <CalendarCheck size={20} />
                  BOOK A TABLE (FREE • EARN +20 🐼)
                </button>
              ) : (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  Online seat booking is not available for this restaurant yet.
                  <span className="mt-2 flex flex-wrap gap-2">
                    {restaurant.phone && (
                      <a href={`tel:${restaurant.phone}`} className="flex items-center gap-1 rounded-lg bg-forest px-3 py-1.5 text-xs font-bold text-white">
                        <Phone size={13} /> Call Restaurant
                      </a>
                    )}
                    {restaurant.website && (
                      <a href={restaurant.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold">
                        <ExternalLink size={13} /> Visit Website
                      </a>
                    )}
                  </span>
                </div>
              )}

              <MenuSection menu={menu} activeCat={activeCat} setActiveCat={setActiveCat} />

              <ReviewSection restaurantId={restaurant.id} onWrite={() => setReviewOpen(true)} />
            </div>

            <aside className="space-y-4">
              {restaurant.latitude && restaurant.longitude ? (
                <iframe
                  title={`Map of ${restaurant.name}`}
                  className="h-64 w-full rounded-2xl border border-stone-200"
                  loading="lazy"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${restaurant.longitude - 0.01},${restaurant.latitude - 0.008},${restaurant.longitude + 0.01},${restaurant.latitude + 0.008}&marker=${restaurant.latitude},${restaurant.longitude}`}
                />
              ) : (
                <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-stone-300 text-sm text-stone-400">
                  Map location not available
                </div>
              )}
              <a href={directionsUrl} target="_blank" rel="noreferrer"
                className="block rounded-xl bg-forest py-3 text-center text-sm font-bold text-white hover:bg-forest-dark">
                Navigate in Google Maps
              </a>
              {location && (
                <p className="text-center text-xs text-stone-400">
                  Directions start from your selected location ({location.label}).
                </p>
              )}
            </aside>
          </div>
        </div>
      </main>
      <BottomNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      {bookingOpen && (
        <BookingModal restaurant={restaurant} onClose={() => setBookingOpen(false)} />
      )}
      {reviewOpen && (
        <ReviewModal restaurantId={restaurant.id} onClose={() => setReviewOpen(false)} />
      )}
    </div>
  );
}

function MenuSection({ menu, activeCat, setActiveCat }: {
  menu: { cats: MenuCategory[]; items: MenuItem[] } | null;
  activeCat: string | null;
  setActiveCat: (id: string) => void;
}) {
  if (!menu || menu.cats.length === 0) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-stone-50 p-5 text-sm text-stone-500">
        Menu not available online. Please contact the restaurant.
      </div>
    );
  }
  const items = menu.items.filter((i) => i.category_id === activeCat);
  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Menu</h2>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {menu.cats.map((c) => (
          <button
            key={c.id} onClick={() => setActiveCat(c.id)}
            className={cn(
              'shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition',
              activeCat === c.id ? 'border-forest bg-forest text-white' : 'border-stone-300 text-stone-600 hover:border-forest/50'
            )}
          >
            {c.name}
          </button>
        ))}
      </div>
      <div className="mt-4 divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200">
        {items.map((i) => (
          <div key={i.id} className="flex items-start gap-3 bg-white p-4">
            <VegDot isVeg={i.is_veg} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-charcoal">{i.name}</p>
              {i.description && <p className="text-xs text-stone-500">{i.description}</p>}
              <p className="mt-0.5 text-sm font-bold">₹{Number(i.price).toLocaleString('en-IN')}</p>
            </div>
            <span className={cn(
              'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold',
              i.available ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
            )}>
              {i.available ? 'Available' : 'Sold Out'}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-stone-400">Menu is for browsing dishes and prices only — no online ordering. Pay at the restaurant.</p>
    </div>
  );
}

function ReviewModal({ restaurantId, onClose }: { restaurantId: string; onClose: () => void }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSaving(true); setError(null);
    const { error: err } = await supabase.from('reviews').upsert({
      restaurant_id: restaurantId, rating, comment: comment || null,
    }, { onConflict: 'user_id,restaurant_id' });
    setSaving(false);
    if (err) { setError(err.message); return; }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-card-hover">
        <h3 className="text-lg font-bold">Write a Review</h3>
        <div className="mt-3 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onClick={() => setRating(n)} type="button">
              <Star size={28} className={n <= rating ? 'text-gold' : 'text-stone-200'} fill={n <= rating ? 'currentColor' : 'none'} />
            </button>
          ))}
        </div>
        <textarea
          value={comment} onChange={(e) => setComment(e.target.value)} rows={4}
          placeholder="Share your dining experience (optional)"
          className="mt-3 w-full rounded-xl border border-stone-300 p-3 text-sm outline-none focus:border-forest"
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold">Cancel</button>
          <button onClick={() => void submit()} disabled={saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-forest py-2.5 text-sm font-bold text-white hover:bg-forest-dark">
            {saving && <Loader2 size={15} className="animate-spin" />} Submit Review
          </button>
        </div>
      </div>
    </div>
  );
}
