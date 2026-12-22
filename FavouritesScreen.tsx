import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { RestaurantCard } from '@/components/RestaurantCard';
import { EmptyState } from '@/components/ui/Shared';
import { useFavourites } from '@/screens/HomeScreen';
import type { Restaurant } from '@/lib/types';

export default function FavouritesScreen() {
  const { profile } = useAuth();
  const { favs, toggle } = useFavourites();
  const [items, setItems] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);

  const load = useCallback(async () => {
    if (!profile) { setLoading(false); return; }
    setLoading(true);
    const { data } = await supabase
      .from('favourites').select('restaurant:restaurants(*)')
      .eq('user_id', profile.id).order('created_at', { ascending: false });
    setItems(
      ((data ?? []) as unknown as { restaurant: Restaurant | null }[])
        .map((d) => d.restaurant)
        .filter((r): r is Restaurant => r !== null)
    );
    setLoading(false);
  }, [profile]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 md:pb-12">
        <h1 className="text-2xl font-extrabold text-forest">Favourites</h1>
        {loading && <p className="mt-6 text-sm text-stone-500">Loading…</p>}
        {!loading && !profile && (
          <div className="mt-6">
            <EmptyState icon={<Heart size={32} />} title="Sign in to save favourite restaurants" />
            <div className="mt-6 text-center">
              <Link to="/auth" className="rounded-xl bg-forest px-8 py-3 text-sm font-bold text-white">Sign In</Link>
            </div>
          </div>
        )}
        {!loading && profile && items.length === 0 && (
          <div className="mt-6">
            <EmptyState
              icon={<Heart size={32} />} title="No favourites yet"
              subtitle="Tap the heart on any restaurant to save it here."
            />
          </div>
        )}
        {!loading && items.length > 0 && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((r) => (
              <RestaurantCard key={r.id} restaurant={r} isFav={favs.has(r.id)} onToggleFav={(x) => { void toggle(x); void load(); }} />
            ))}
          </div>
        )}
      </main>
      <BottomNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
