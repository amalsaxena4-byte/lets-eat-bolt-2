import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, MapPin, PawPrint, Receipt, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { EmptyState, StatusBadge } from '@/components/ui/Shared';
import { BillModal } from '@/components/BillModal';
import { latePenalty } from '@/lib/format';
import { BOOKING_REWARD_PANDAS } from '@/lib/constants';
import type { Booking, BillRequest, Restaurant } from '@/lib/types';
import { cn } from '@/lib/cn';

export default function MyBookingsScreen() {
  const { profile, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<'UPCOMING' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'>('UPCOMING');
  const [rows, setRows] = useState<(Booking & { restaurant: Restaurant | null; bill: BillRequest | null })[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [billFor, setBillFor] = useState<(Booking & { restaurant: Restaurant | null; bill: BillRequest | null }) | null>(null);
  const [cancelFor, setCancelFor] = useState<typeof rows[number] | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data } = await supabase
      .from('bookings').select('*, restaurant:restaurants(*), bill:bill_requests(*)')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false }).limit(100);
    setRows((data as typeof rows) ?? []);
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    if (profile) void load();
    else if (!authLoading) setLoading(false);
  }, [profile, authLoading, load]);

  const filtered = rows.filter((b) => {
    if (tab === 'UPCOMING') return ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(b.status);
    return b.status === tab;
  });

  if (!profile && !authLoading) {
    return (
      <div className="min-h-screen">
        <Header onOpenNotifications={() => setNotifOpen(true)} />
        <main className="mx-auto max-w-2xl px-4 py-16">
          <EmptyState
            icon={<Receipt size={32} />} title="Sign in to see your bookings"
            subtitle="Your seat reservations, bills and Panda rewards live in your account."
          />
          <div className="mt-6 text-center">
            <Link to="/auth" className="rounded-xl bg-forest px-8 py-3 text-sm font-bold text-white">Sign In</Link>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-4xl px-4 pb-28 pt-6 md:pb-12">
        <h1 className="text-2xl font-extrabold text-forest">My Bookings</h1>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          {([['UPCOMING', 'Upcoming'], ['PENDING_CONFIRMATION', 'Pending'], ['CONFIRMED', 'Confirmed'], ['COMPLETED', 'Completed'], ['CANCELLED', 'Cancelled']] as const).map(([key, label]) => (
            <button
              key={key} onClick={() => setTab(key)}
              className={cn(
                'shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition',
                tab === key ? 'border-forest bg-forest text-white' : 'border-stone-300 bg-white text-stone-600'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {loading && <p className="mt-8 text-sm text-stone-500">Loading bookings…</p>}
        {!loading && filtered.length === 0 && (
          <div className="mt-6">
            <EmptyState
              icon={<Receipt size={32} />} title="No bookings in this tab"
              subtitle="Book a table from any restaurant page — it's free, and you earn +20 Pandas when you dine."
            />
          </div>
        )}

        <div className="mt-5 space-y-4">
          {filtered.map((b) => (
            <div key={b.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-400">{b.booking_code}</p>
                  <Link to={`/restaurant/${b.restaurant_id}`} className="text-lg font-bold text-charcoal hover:text-forest">
                    {b.restaurant?.name ?? 'Restaurant'}
                  </Link>
                </div>
                <StatusBadge status={b.status} />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-600">
                <span>{new Date(b.booking_date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', dateStyle: 'medium' })}</span>
                <span>{b.booking_time.slice(0, 5)}</span>
                <span>{b.guests} guest{b.guests > 1 ? 's' : ''}</span>
                <span>{b.table_preference}</span>
              </div>
              <p className="mt-2 inline-flex rounded-full bg-gold-50 px-2.5 py-1 text-xs font-bold text-charcoal ring-1 ring-gold/40">
                Free Seat Reservation • Pay at Restaurant (Earn +{BOOKING_REWARD_PANDAS} 🐼 Pandas)
              </p>

              {b.bill && (
                <div className="mt-3 rounded-xl border border-gold/50 bg-gold-50 p-3">
                  {b.bill.status === 'PENDING' ? (
                    <>
                      <p className="text-sm font-bold text-charcoal">
                        Bill of ₹{Number(b.bill.gross_amount).toLocaleString('en-IN')} received — apply coupon & Pandas
                      </p>
                      <button
                        onClick={() => setBillFor(b)}
                        className="mt-2 flex items-center gap-1.5 rounded-xl bg-tomato px-4 py-2 text-sm font-bold text-white hover:bg-tomato-dark"
                      >
                        <PawPrint size={15} /> Pay Bill / Apply Discounts
                      </button>
                    </>
                  ) : (
                    <p className="text-sm font-semibold text-charcoal">
                      Final Payable at Restaurant: ₹{Number(b.bill.net_amount).toLocaleString('en-IN')}
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">RECEIPT READY</span>
                    </p>
                  )}
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={b.restaurant?.latitude
                    ? `https://www.google.com/maps/dir/?api=1&destination=${b.restaurant.latitude},${b.restaurant.longitude}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.restaurant?.name ?? '')}`}
                  target="_blank" rel="noreferrer"
                  className="flex items-center gap-1.5 rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-semibold text-stone-600 hover:border-forest hover:text-forest"
                >
                  <MapPin size={13} /> Get Directions
                </a>
                {['PENDING_CONFIRMATION', 'CONFIRMED'].includes(b.status) && (
                  <button
                    onClick={() => setCancelFor(b)}
                    className="flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <X size={13} /> Cancel Booking
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
      <BottomNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      {billFor && (
        <BillModal
          booking={billFor}
          onClose={() => setBillFor(null)}
          onSettled={() => { setBillFor(null); void load(); }}
        />
      )}
      {cancelFor && (
        <CancelModal
          booking={cancelFor}
          onClose={() => setCancelFor(null)}
          onCancelled={() => { setCancelFor(null); void load(); }}
        />
      )}
    </div>
  );
}

export function CancelModal({ booking, onClose, onCancelled }: {
  booking: Booking;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const penalty = latePenalty(booking.booking_date, booking.booking_time);

  async function confirm() {
    setBusy(true); setError(null);
    const { data, error: err } = await supabase.rpc('cancel_booking_rpc', { p_booking_id: booking.id });
    setBusy(false);
    if (err) { setError(err.message); return; }
    onCancelled();
    if (data && (data as { penalty: number }).penalty > 0) {
      window.alert(`Booking cancelled. ${(data as { penalty: number }).penalty} Pandas deducted as a late-cancellation penalty.`);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-card-hover">
        <h3 className="text-lg font-bold">Cancel Booking {booking.booking_code}?</h3>
        {penalty === 0 ? (
          <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
            This cancellation is free (more than 2 hours before your slot). No Pandas deducted.
          </p>
        ) : (
          <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-600">
            Late cancellation: this slot is within 2 hours. A penalty of
            <span className="font-bold"> {penalty} Pandas (₹{penalty})</span> will be deducted
            ({penalty} Pandas per started hour inside the 2-hour window).
          </p>
        )}
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold">Keep Booking</button>
          <button
            onClick={() => void confirm()} disabled={busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {busy && <Loader2 size={15} className="animate-spin" />} Cancel Booking
          </button>
        </div>
      </div>
    </div>
  );
}
