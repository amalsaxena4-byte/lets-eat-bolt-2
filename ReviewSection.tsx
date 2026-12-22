import { useEffect, useState } from 'react';
import { Flag, Loader2, Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { Review } from '@/lib/types';

export function ReviewSection({ restaurantId, onWrite }: {
  restaurantId: string; onWrite: () => void;
}) {
  const { profile } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      const { data } = await supabase
        .from('reviews').select('*, profiles(username)').eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false }).limit(20);
      setReviews((data as Review[]) ?? []);
      setLoading(false);
    })();
  }, [restaurantId]);

  async function report(reviewId: string) {
    const reason = window.prompt('Why are you reporting this review?');
    if (!reason) return;
    await supabase.from('review_reports').insert({ review_id: reviewId, reason });
    window.alert('Thank you. Our team will review this content.');
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">Reviews</h2>
        {profile && (
          <button onClick={onWrite} className="flex items-center gap-1.5 rounded-xl border border-forest px-3.5 py-2 text-sm font-semibold text-forest hover:bg-forest-50">
            <Star size={15} /> Write a Review
          </button>
        )}
      </div>
      {loading && <p className="text-sm text-stone-500">Loading reviews…</p>}
      {!loading && reviews.length === 0 && (
        <p className="rounded-2xl border border-dashed border-stone-300 p-5 text-sm text-stone-500">
          No reviews yet. Diners who visited can share their experience.
        </p>
      )}
      <div className="space-y-3">
        {reviews.map((r) => (
          <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-50 font-bold text-forest">
                  {(r.profiles?.username ?? 'U').charAt(0).toUpperCase()}
                </span>
                <div>
                  <p className="text-sm font-semibold">{r.profiles?.username ?? 'Guest'}</p>
                  <p className="text-xs text-stone-400">
                    {new Date(r.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-0.5 rounded-lg bg-gold-50 px-2 py-0.5 text-xs font-bold text-gold-dark ring-1 ring-gold/40">
                  <Star size={11} fill="currentColor" /> {r.rating}
                </span>
                {profile && profile.id !== r.user_id && (
                  <button onClick={() => void report(r.id)} title="Report review" className="text-stone-300 hover:text-tomato">
                    <Flag size={14} />
                  </button>
                )}
              </div>
            </div>
            {r.comment && <p className="mt-2 text-sm text-stone-600">{r.comment}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
