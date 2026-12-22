import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, Plus, Receipt, ShieldAlert, Store, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { EmptyState, StatusBadge } from '@/components/ui/Shared';
import { MenuManager } from '@/components/owner/MenuManager';
import { CUISINES, INDIAN_STATES } from '@/lib/constants';
import { inr } from '@/lib/format';
import type { Booking, BillRequest, Restaurant } from '@/lib/types';
import { cn } from '@/lib/cn';

const inputCls = 'w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-forest';
const CUISINE_OPTIONS = CUISINES;

export default function OwnerScreen() {
  const { profile, loading } = useAuth();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('restaurants').select('*').eq('owner_id', profile.id).order('created_at');
    setRestaurants((data as Restaurant[]) ?? []);
    setActiveId((prev) => prev ?? (data as Restaurant[] | null)?.[0]?.id ?? null);
  }, [profile]);

  useEffect(() => { if (profile) void load(); }, [profile, load]);

  if (loading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-stone-400" /></div>;

  if (!profile) {
    return (
      <div className="min-h-screen">
        <Header onOpenNotifications={() => setNotifOpen(true)} />
        <main className="mx-auto max-w-2xl px-4 py-16">
          <EmptyState icon={<Store size={32} />} title="Sign in as a restaurant owner" subtitle="Create an account choosing 'I own a Restaurant' to list your restaurant." />
          <div className="mt-6 text-center">
            <Link to="/auth" className="rounded-xl bg-forest px-8 py-3 text-sm font-bold text-white">Sign In</Link>
          </div>
        </main>
      </div>
    );
  }

  const active = restaurants.find((r) => r.id === activeId) ?? null;

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 md:pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-forest">Restaurant Owner Dashboard</h1>
          <button
            onClick={() => setRegisterOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2.5 text-sm font-bold text-white hover:bg-forest-dark"
          >
            <Plus size={16} /> Register Restaurant
          </button>
        </div>

        {restaurants.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={<Store size={32} />} title="No restaurants yet"
              subtitle="Register your restaurant to manage menus, accept reservations and send bills to diners."
            />
          </div>
        ) : (
          <>
            <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
              {restaurants.map((r) => (
                <button
                  key={r.id} onClick={() => setActiveId(r.id)}
                  className={cn(
                    'shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition',
                    activeId === r.id ? 'border-forest bg-forest text-white' : 'border-stone-300 bg-white text-stone-600'
                  )}
                >
                  {r.name}
                </button>
              ))}
            </div>
            {active && <OwnerTabs restaurant={active} onChanged={load} />}
          </>
        )}

        <ClaimDemoSection owned={restaurants} onClaimed={() => void load()} />

        {active && <BookingQueue restaurant={active} />}
      </main>
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      {registerOpen && (
        <RegisterModal
          onClose={() => setRegisterOpen(false)}
          onDone={() => { setRegisterOpen(false); void load(); }}
        />
      )}
    </div>
  );
}

function ClaimDemoSection({ owned, onClaimed }: { owned: Restaurant[]; onClaimed: () => void }) {
  const { profile } = useAuth();
  const [claimable, setClaimable] = useState<Restaurant[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase
        .from('restaurants').select('*')
        .eq('source', 'DEMO').is('owner_id', null)
        .order('name').limit(20);
      setClaimable((data as Restaurant[]) ?? []);
    })();
  }, [owned.length]);

  if (!profile || claimable.length === 0) return null;

  async function claim(r: Restaurant) {
    setBusyId(r.id); setError(null);
    const { error: err } = await supabase.rpc('claim_demo_restaurant', { p_restaurant_id: r.id });
    setBusyId(null);
    if (err) { setError(err.message); return; }
    onClaimed();
  }

  return (
    <section className="mt-8 rounded-2xl border border-gold/50 bg-gold-50 p-5">
      <h2 className="font-bold">Claim a demo restaurant for testing</h2>
      <p className="mt-1 text-sm text-stone-600">
        These demo listings have no owner yet. Claim one to test the reservation queue, menu manager
        and bill flow against it — diners who book there will appear in your queue.
      </p>
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {claimable.map((r) => (
          <button
            key={r.id} onClick={() => void claim(r)} disabled={busyId === r.id}
            className="flex items-center gap-1.5 rounded-full border border-forest bg-white px-4 py-2 text-sm font-semibold text-forest hover:bg-forest-50 disabled:opacity-60"
          >
            {busyId === r.id && <Loader2 size={14} className="animate-spin" />}
            {r.name} · {r.city}
          </button>
        ))}
      </div>
    </section>
  );
}

function OwnerTabs({ restaurant, onChanged }: { restaurant: Restaurant; onChanged: () => void }) {  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <DetailsForm restaurant={restaurant} onChanged={onChanged} />
      <MenuManager restaurant={restaurant} />
    </div>
  );
}

function DetailsForm({ restaurant, onChanged }: { restaurant: Restaurant; onChanged: () => void }) {
  const [form, setForm] = useState({
    name: restaurant.name, phone: restaurant.phone ?? '', website: restaurant.website ?? '',
    address_line: restaurant.address_line ?? '', area: restaurant.area ?? '',
    city: restaurant.city ?? '', state: restaurant.state ?? 'Uttar Pradesh', pincode: restaurant.pincode ?? '',
    price_for_two: restaurant.price_for_two?.toString() ?? '',
    opening_hours: restaurant.opening_hours ?? '',
    pure_veg: restaurant.pure_veg, fine_dining: restaurant.fine_dining,
    booking_enabled: restaurant.booking_enabled, image_url: restaurant.image_url ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaving(true);
    await supabase.from('restaurants').update({
      name: form.name, phone: form.phone || null, website: form.website || null,
      address_line: form.address_line || null, area: form.area || null,
      city: form.city || null, state: form.state || null, pincode: form.pincode || null,
      price_for_two: form.price_for_two ? Number(form.price_for_two) : null,
      opening_hours: form.opening_hours || null,
      pure_veg: form.pure_veg, fine_dining: form.fine_dining,
      booking_enabled: form.booking_enabled, image_url: form.image_url || null,
    }).eq('id', restaurant.id);
    setSaving(false); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onChanged();
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">Restaurant Details</h2>
        <StatusBadge status={restaurant.verification_status} />
      </div>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className={cn(inputCls, 'sm:col-span-2')} />
        <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (verified)" className={inputCls} />
        <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="Website (optional)" className={inputCls} />
        <input value={form.address_line} onChange={(e) => setForm({ ...form, address_line: e.target.value })} placeholder="Street address" className={cn(inputCls, 'sm:col-span-2')} />
        <input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Area / Locality" className={inputCls} />
        <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" className={inputCls} />
        <select value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className={inputCls}>
          {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="PIN code" className={inputCls} />
        <input value={form.price_for_two} onChange={(e) => setForm({ ...form, price_for_two: e.target.value.replace(/\D/g, '') })} placeholder="Price for two (₹)" className={inputCls} />
        <input value={form.opening_hours} onChange={(e) => setForm({ ...form, opening_hours: e.target.value })} placeholder='Hours e.g. "12:00 - 23:00, all days"' className={inputCls} />
        <input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="Photo URL" className={cn(inputCls, 'sm:col-span-2')} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {([['pure_veg', 'Pure Veg'], ['fine_dining', 'Fine Dining'], ['booking_enabled', 'Online Seat Booking']] as const).map(([key, label]) => (
          <button
            key={key} type="button"
            onClick={() => setForm({ ...form, [key]: !form[key] })}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-bold transition',
              form[key] ? 'border-forest bg-forest text-white' : 'border-stone-300 text-stone-500'
            )}
          >
            {form[key] ? '✓ ' : ''}{label}
          </button>
        ))}
      </div>
      <button
        onClick={() => void save()} disabled={saving}
        className="mt-4 flex items-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-sm font-bold text-white hover:bg-forest-dark disabled:opacity-60"
      >
        {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
        {saved ? 'Saved!' : 'Save Details'}
      </button>
      <p className="mt-2 text-xs text-stone-400">
        New registrations show as Pending until an admin verifies them. Verification details (FSSAI / business proof) can be requested by the admin team.
      </p>
    </div>
  );
}

function BookingQueue({ restaurant }: { restaurant: Restaurant }) {
  const { profile } = useAuth();
  const [bookings, setBookings] = useState<(Booking & { bill: BillRequest | null })[]>([]);
  const [billFor, setBillFor] = useState<Booking | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('bookings').select('*, bill:bill_requests(*)')
      .eq('restaurant_id', restaurant.id)
      .order('created_at', { ascending: false }).limit(50);
    setBookings((data as typeof bookings) ?? []);
  }, [restaurant.id]);

  useEffect(() => { void load(); }, [load]);

  // Live-refresh the queue so diner confirmations and settled receipts appear without a manual reload
  useEffect(() => {
    const channel = supabase
      .channel(`owner-queue-${restaurant.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `restaurant_id=eq.${restaurant.id}` }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bill_requests', filter: `restaurant_id=eq.${restaurant.id}` }, () => { void load(); })
      .subscribe();
    return () => { void channel.unsubscribe(); };
  }, [restaurant.id, load]);

  async function setStatus(b: Booking, status: Booking['status']) {
    await supabase.from('bookings').update({ status }).eq('id', b.id);
    await supabase.rpc('notify_booking_status', { p_booking_id: b.id, p_status: status === 'CONFIRMED' ? 'Confirmed' : status === 'REJECTED' ? 'Rejected' : status });
    void load();
  }

  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold">Reservation & Billing Queue</h2>
      {bookings.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-stone-300 p-5 text-sm text-stone-500">
          No reservations yet for {restaurant.name}.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {bookings.map((b) => (
            <div key={b.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-400">{b.booking_code}</p>
                  <p className="font-bold">{new Date(b.booking_date + 'T00:00').toLocaleDateString('en-IN', { dateStyle: 'medium' })} · {b.booking_time.slice(0, 5)} · {b.guests} guests</p>
                  <p className="text-sm text-stone-500">{b.table_preference}{b.special_requests ? ` · ${b.special_requests}` : ''}</p>
                </div>
                <StatusBadge status={b.status} />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {b.status === 'PENDING_CONFIRMATION' && (
                  <>
                    <button onClick={() => void setStatus(b, 'CONFIRMED')} className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                      <Check size={14} /> Accept
                    </button>
                    <button onClick={() => void setStatus(b, 'REJECTED')} className="flex items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50">
                      <X size={14} /> Reject
                    </button>
                  </>
                )}
                {b.status === 'CONFIRMED' && !b.bill && (
                  <button onClick={() => setBillFor(b)} className="flex items-center gap-1.5 rounded-xl bg-tomato px-4 py-2 text-xs font-bold text-white hover:bg-tomato-dark">
                    <Receipt size={14} /> Send Payment Bill to User
                  </button>
                )}
                {b.bill && (
                  <div className="rounded-xl bg-gold-50 px-4 py-2 text-xs font-bold text-charcoal ring-1 ring-gold/40">
                    {b.bill.status === 'PENDING'
                      ? `Bill ${inr(Number(b.bill.gross_amount))} sent — awaiting diner discounts`
                      : `Final Payable: ${inr(Number(b.bill.net_amount ?? 0))} (coupon -${inr(Number(b.bill.coupon_discount))}, pandas -${inr(Number(b.bill.panda_discount))})`}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {billFor && (
        <SendBillModal
          booking={billFor}
          ownerId={profile?.id ?? null}
          onClose={() => setBillFor(null)}
          onSent={() => { setBillFor(null); void load(); }}
        />
      )}
    </section>
  );
}

function SendBillModal({ booking, ownerId, onClose, onSent }: {
  booking: Booking; ownerId: string | null; onClose: () => void; onSent: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const gross = Number(amount);
    if (!gross || gross <= 0) { setError('Enter a valid bill amount.'); return; }
    setBusy(true); setError(null);
    const { error: err } = await supabase.from('bill_requests').insert({
      booking_id: booking.id,
      restaurant_id: booking.restaurant_id,
      gross_amount: gross,
    });
    if (err) { setError(err.message); setBusy(false); return; }
    // Notify the diner
    const { data: b } = await supabase.from('bookings').select('user_id').eq('id', booking.id).maybeSingle();
    if (b) {
      await supabase.rpc('insert_notification', {
        p_user_id: (b as { user_id: string }).user_id,
        p_title: 'Payment Bill Request',
        p_body: `A bill of ${inr(gross)} was sent for booking ${booking.booking_code}. Apply coupons & Pandas before paying at the restaurant.`,
        p_type: 'BILL',
      });
    }
    setBusy(false);
    onSent();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-card-hover">
        <h3 className="text-lg font-bold">Send Payment Bill</h3>
        <p className="text-sm text-stone-500">Booking {booking.booking_code}</p>
        <input
          value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))}
          placeholder="Gross Bill Amount (₹)" inputMode="numeric"
          className="mt-4 w-full rounded-xl border border-stone-300 px-4 py-3 text-lg font-bold outline-none focus:border-forest"
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold">Cancel</button>
          <button
            onClick={() => void send()} disabled={busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-tomato py-2.5 text-sm font-bold text-white hover:bg-tomato-dark disabled:opacity-60"
          >
            {busy && <Loader2 size={15} className="animate-spin" />} Send Bill
          </button>
        </div>
      </div>
    </div>
  );
}

function RegisterModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { profile, refreshProfile } = useAuth();
  const [form, setForm] = useState({
    name: '', phone: '', address_line: '', area: '', city: '', state: 'Uttar Pradesh',
    pincode: '', cuisines: [] as string[], price_for_two: '', fssai: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleCuisine(c: string) {
    setForm((f) => ({
      ...f,
      cuisines: f.cuisines.includes(c) ? f.cuisines.filter((x) => x !== c) : [...f.cuisines, c],
    }));
  }

  async function submit() {
    if (!form.name.trim() || !form.phone.trim() || !form.city.trim()) {
      setError('Name, phone and city are required.'); return;
    }
    setBusy(true); setError(null);
    const { data, error: err } = await supabase
      .from('restaurants')
      .insert({
        owner_id: profile?.id,
        name: form.name,
        phone: form.phone,
        address_line: form.address_line || null,
        area: form.area || null,
        city: form.city,
        state: form.state,
        pincode: form.pincode || null,
        cuisines: form.cuisines,
        price_for_two: form.price_for_two ? Number(form.price_for_two) : null,
        source: 'OWNER',
        verification_status: 'PENDING',
        booking_enabled: true,
      })
      .select('id')
      .maybeSingle();
    if (err || !data) { setError(err?.message ?? 'Could not save.'); setBusy(false); return; }

    if (profile && profile.role === 'USER') {
      await supabase.rpc('promote_to_owner');
      await refreshProfile();
    }
    setBusy(false);
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative mx-auto my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-card-hover">
        <div className="flex items-center gap-2">
          <ShieldAlert size={20} className="text-amber-500" />
          <h3 className="text-lg font-extrabold">Register Your Restaurant</h3>
        </div>
        <p className="mt-1 text-sm text-stone-500">
          Your listing goes live after admin verification. Keep your FSSAI / business phone handy for the verification call.
        </p>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Restaurant Name *" className={cn(inputCls, 'sm:col-span-2')} />
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Business Phone *" className={inputCls} />
          <input value={form.fssai} onChange={(e) => setForm({ ...form, fssai: e.target.value })} placeholder="FSSAI / proof ref (optional)" className={inputCls} />
          <input value={form.address_line} onChange={(e) => setForm({ ...form, address_line: e.target.value })} placeholder="Street address" className={cn(inputCls, 'sm:col-span-2')} />
          <input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Area / Locality" className={inputCls} />
          <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City *" className={inputCls} />
          <select value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className={inputCls}>
            {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <input value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="PIN code" className={inputCls} />
          <input value={form.price_for_two} onChange={(e) => setForm({ ...form, price_for_two: e.target.value.replace(/\D/g, '') })} placeholder="Price for two (₹)" className={inputCls} />
        </div>
        <p className="mt-3 text-xs font-bold uppercase tracking-wide text-stone-400">Cuisines</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {CUISINE_OPTIONS.map((c) => (
            <button
              key={c} type="button" onClick={() => toggleCuisine(c)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-semibold',
                form.cuisines.includes(c) ? 'border-forest bg-forest text-white' : 'border-stone-300 text-stone-600'
              )}
            >
              {c}
            </button>
          ))}
        </div>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold">Cancel</button>
          <button
            onClick={() => void submit()} disabled={busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-forest py-2.5 text-sm font-bold text-white hover:bg-forest-dark disabled:opacity-60"
          >
            {busy && <Loader2 size={15} className="animate-spin" />} Submit for Verification
          </button>
        </div>
      </div>
    </div>
  );
}

