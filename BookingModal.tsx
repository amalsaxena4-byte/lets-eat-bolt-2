import { useMemo, useState } from 'react';
import { CalendarCheck, Loader2, PawPrint, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { TABLE_PREFERENCES, TIME_SLOTS } from '@/lib/constants';
import type { Restaurant } from '@/lib/types';
import { cn } from '@/lib/cn';

const inputCls = 'w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-forest';

export function BookingModal({ restaurant, onClose }: { restaurant: Restaurant; onClose: () => void }) {
  const { profile, refreshProfile } = useAuth();
  const [date, setDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [time, setTime] = useState('19:30');
  const [guests, setGuests] = useState(2);
  const [preference, setPreference] = useState(TABLE_PREFERENCES[0]);
  const [requests, setRequests] = useState('');
  const [name, setName] = useState(profile?.username ?? '');
  const [phone, setPhone] = useState((profile?.phone ?? '').replace('+91', ''));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string } | null>(null);

  const minDate = new Date().toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);

  const slots = useMemo(() => TIME_SLOTS, []);

  async function submit() {
    setError(null);
    if (!/^[1-9][0-9]{9}$/.test(phone)) { setError('Enter a valid 10-digit Indian mobile number.'); return; }
    if (date < minDate) { setError('Choose a future date.'); return; }
    setSaving(true);
    const { data, error: err } = await supabase
      .from('bookings')
      .insert({
        restaurant_id: restaurant.id,
        booking_date: date,
        booking_time: time,
        guests,
        table_preference: preference,
        special_requests: requests || null,
        payment_mode: 'PAY_AT_RESTAURANT',
      })
      .select('id, booking_code')
      .maybeSingle();
    setSaving(false);
    if (err || !data) {
      setError(err?.message ?? 'Could not save the booking. Please try again.');
      return;
    }
    const bookingId = (data as { id?: string } | null)?.id;
    if (bookingId) {
      const { error: rpcErr } = await supabase.rpc('notify_new_booking', { p_booking_id: bookingId });
      if (rpcErr) {
        // Booking saved; only the notification failed.
        console.warn('notify_new_booking failed:', rpcErr.message);
      }
    }
    await refreshProfile();
    setDone({ code: (data as { booking_code: string }).booking_code });
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative mx-auto my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-card-hover">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full p-1.5 text-stone-400 hover:bg-stone-100">
          <X size={18} />
        </button>

        {done ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CalendarCheck size={28} />
            </div>
            <h3 className="mt-4 text-xl font-extrabold text-forest">Seat Booking Submitted!</h3>
            <p className="mt-2 text-sm text-stone-600">
              Booking ID <span className="font-bold">{done.code}</span> is now
              <span className="font-semibold text-amber-700"> Pending Confirmation</span>.
              The restaurant will confirm shortly. You&apos;ll get a notification.
            </p>
            <p className="mt-3 rounded-xl bg-gold-50 p-3 text-sm font-semibold text-charcoal ring-1 ring-gold/40">
              Free Seat Reservation • Pay at Restaurant (Earn +20 🐼 Pandas)
            </p>
            <button onClick={onClose} className="mt-5 w-full rounded-xl bg-forest py-3 font-bold text-white hover:bg-forest-dark">
              Done
            </button>
          </div>
        ) : (
          <>
            <h3 className="text-lg font-extrabold">Book a Table</h3>
            <p className="text-sm text-stone-500">{restaurant.name}</p>
            <p className="mt-2 rounded-xl bg-gold-50 px-3 py-2 text-xs font-semibold text-charcoal ring-1 ring-gold/40">
              Free Seat Reservation • Pay at Restaurant (Earn +20 🐼 Pandas) — no online payment needed.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Restaurant</label>
                <input readOnly value={restaurant.name} className={cn(inputCls, 'bg-stone-100 text-stone-500')} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Your Name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Phone</label>
                  <div className="flex gap-1.5">
                    <span className="rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 text-sm font-semibold text-stone-600">+91</span>
                    <input
                      inputMode="numeric" maxLength={10} value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      className={cn(inputCls, 'flex-1')}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Date</label>
                  <input type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Time</label>
                  <select value={time} onChange={(e) => setTime(e.target.value)} className={inputCls}>
                    {slots.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Guests</label>
                  <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className={inputCls}>
                    {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n} {n === 20 ? '20+' : n === 1 ? 'guest' : 'guests'}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Table Preference</label>
                  <select value={preference} onChange={(e) => setPreference(e.target.value)} className={inputCls}>
                    {TABLE_PREFERENCES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wide text-stone-400">Special Requests (optional)</label>
                <textarea
                  rows={2} value={requests} onChange={(e) => setRequests(e.target.value)}
                  placeholder="Birthday, high chair, quiet corner…"
                  className={inputCls}
                />
              </div>
              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
              <button
                onClick={() => void submit()} disabled={saving || date < today}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-tomato py-3.5 font-extrabold text-white hover:bg-tomato-dark disabled:opacity-60"
              >
                {saving ? <Loader2 size={17} className="animate-spin" /> : <PawPrint size={17} />}
                CONFIRM SEAT BOOKING
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
