import { Link } from 'react-router-dom';
import { Heart, MapPin, Star, Utensils } from 'lucide-react';
import type { Restaurant } from '@/lib/types';
import { distanceLabel, isOpenNow, priceTier } from '@/lib/format';
import { useLocationContext } from '@/context/LocationContext';
import { cn } from '@/lib/cn';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

export function RestaurantCard({
  restaurant, isFav, onToggleFav,
}: {
  restaurant: Restaurant;
  isFav: boolean;
  onToggleFav: (r: Restaurant) => void;
}) {
  const { location } = useLocationContext();
  const { profile } = useAuth();
  const open = isOpenNow(restaurant.opening_hours);
  const dist = distanceLabel(restaurant, location?.lat != null && location?.lng != null
    ? { lat: location.lat, lng: location.lng } : null);

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-card transition hover:shadow-card-hover">
      <div className="relative h-44 overflow-hidden bg-stone-100">
        {restaurant.image_url ? (
          <img
            src={restaurant.image_url}
            alt={restaurant.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-stone-300">
            <Utensils size={36} />
          </div>
        )}
        <div className="absolute left-2 top-2 flex gap-1">
          {restaurant.source === 'DEMO' && (
            <span className="rounded-full bg-yellow-50/95 px-2 py-0.5 text-[10px] font-bold text-yellow-800 ring-1 ring-yellow-300">
              DEMO LISTING
            </span>
          )}
          {restaurant.verification_status === 'VERIFIED' && restaurant.source === 'OWNER' && (
            <span className="rounded-full bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white">
              VERIFIED
            </span>
          )}
        </div>
        {profile && (
          <button
            onClick={() => onToggleFav(restaurant)}
            title={isFav ? 'Remove from favourites' : 'Save to favourites'}
            className={cn(
              'absolute right-2 top-2 rounded-full bg-white/95 p-2 shadow transition hover:scale-110',
              isFav ? 'text-tomato' : 'text-stone-400'
            )}
          >
            <Heart size={16} fill={isFav ? 'currentColor' : 'none'} />
          </button>
        )}
        {open !== null && (
          <span className={cn(
            'absolute bottom-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-bold text-white',
            open ? 'bg-emerald-600' : 'bg-stone-700/90'
          )}>
            {open ? 'Open Now' : 'Closed'}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/restaurant/${restaurant.id}`} className="min-w-0">
            <h3 className="truncate font-bold text-charcoal hover:text-forest">{restaurant.name}</h3>
          </Link>
          {restaurant.rating_avg > 0 && (
            <span className="flex shrink-0 items-center gap-1 rounded-lg bg-forest px-1.5 py-0.5 text-xs font-bold text-white">
              <Star size={11} fill="currentColor" /> {Number(restaurant.rating_avg).toFixed(1)}
            </span>
          )}
        </div>
        <p className="truncate text-xs text-stone-500">{restaurant.cuisines.slice(0, 3).join(' • ')}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
          {restaurant.review_count > 0 && <span>{restaurant.review_count} reviews</span>}
          {restaurant.price_for_two && <span>₹{restaurant.price_for_two} for two · {priceTier(restaurant.price_for_two)}</span>}
        </p>
        <p className="flex items-center gap-1 text-xs text-stone-500">
          <MapPin size={12} className="shrink-0 text-tomato" />
          {[restaurant.area, restaurant.city, dist].filter(Boolean).join(', ')}
        </p>
        <div className="mt-auto pt-3">
          <Link
            to={`/restaurant/${restaurant.id}`}
            className="block rounded-xl bg-forest py-2.5 text-center text-sm font-semibold text-white transition hover:bg-forest-dark"
          >
            View Restaurant
          </Link>
        </div>
      </div>
    </div>
  );
}

export async function toggleFavourite(
  userId: string, restaurantId: string, isFav: boolean
): Promise<boolean> {
  if (isFav) {
    await supabase.from('favourites')
      .delete().eq('user_id', userId).eq('restaurant_id', restaurantId);
    return false;
  }
  await supabase.from('favourites').insert({ user_id: userId, restaurant_id: restaurantId });
  return true;
}
