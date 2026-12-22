import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, LogOut, MapPin, PawPrint, Receipt, Save, Star, Trash2, User as UserIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { EmptyState } from '@/components/ui/Shared';
import { useLocationContext } from '@/context/LocationContext';
import type { Address, Review } from '@/lib/types';

const inputCls = 'w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-forest';

export default function ProfileScreen() {
  const { profile, loading, refreshProfile, signOut } = useAuth();
  const { setLocation } = useLocationContext();
  const [notifOpen, setNotifOpen] = useState(false);
  const [username, setUsername] = useState(profile?.username ?? '');
  const [phone, setPhone] = useState((profile?.phone ?? '').replace('+91', ''));
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [reviews, setReviews] = useState<(Review & { restaurant: { name: string } | null })[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    const [addr, revs] = await Promise.all([
      supabase.from('addresses').select('*').eq('user_id', profile.id).order('created_at'),
      supabase.from('reviews').select('*, restaurant:restaurants(name)').eq('user_id', profile.id).order('created_at'),
    ]);
    setAddresses((addr.data as Address[]) ?? []);
    setReviews((revs.data as typeof reviews) ?? []);
  }, [profile]);

  useEffect(() => {
    if (profile) {
      setUsername(profile.username);
      setPhone((profile.phone ?? '').replace('+91', ''));
      void load();
    }
  }, [profile, load]);

  if (loading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-stone-400" /></div>;

  if (!profile) {
    return (
      <div className="min-h-screen">
        <Header onOpenNotifications={() => setNotifOpen(true)} />
        <main className="mx-auto max-w-2xl px-4 py-16">
          <EmptyState icon={<UserIcon size={32} />} title="Sign in to view your profile" />
          <div className="mt-6 text-center">
            <Link to="/auth" className="rounded-xl bg-forest px-8 py-3 text-sm font-bold text-white">Sign In</Link>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  async function saveProfile() {
    if (!/^[1-9][0-9]{9}$/.test(phone)) { window.alert('Phone must be 10 digits.'); return; }
    setSaving(true);
    await supabase.from('profiles').update({ username, phone: `+91${phone}` }).eq('id', profile!.id);
    await refreshProfile();
    setSaving(false); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 pb-28 pt-6 md:pb-12">
        <h1 className="text-2xl font-extrabold text-forest">My Profile</h1>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
          <h2 className="font-bold">Account</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" className={inputCls} />
            <div className="flex gap-1.5">
              <span className="rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-600">+91</span>
              <input
                inputMode="numeric" maxLength={10} value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                className={inputCls} placeholder="Phone"
              />
            </div>
          </div>
          <button
            onClick={() => void saveProfile()} disabled={saving}
            className="mt-3 flex items-center gap-1.5 rounded-xl bg-forest px-5 py-2.5 text-sm font-bold text-white hover:bg-forest-dark disabled:opacity-60"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {saved ? 'Saved!' : 'Save Profile'}
          </button>
          <p className="mt-2 text-xs text-stone-400">Role: {profile.role} · Email is managed through sign-in.</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <Link to="/wallet" className="flex items-center gap-3 rounded-2xl border border-gold/50 bg-gold-50 p-5 shadow-card transition hover:shadow-card-hover">
            <PawPrint size={24} className="text-gold-dark" />
            <div>
              <p className="font-bold">Panda Wallet</p>
              <p className="text-sm text-stone-500">{profile.panda_balance} Pandas · transaction history</p>
            </div>
          </Link>
          <Link to="/bookings" className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-card transition hover:shadow-card-hover">
            <Receipt size={24} className="text-forest" />
            <div>
              <p className="font-bold">My Bookings</p>
              <p className="text-sm text-stone-500">Reservations, bills, receipts</p>
            </div>
          </Link>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
          <h2 className="font-bold">Saved Addresses</h2>
          {addresses.length === 0 && (
            <p className="mt-2 text-sm text-stone-500">
              No saved addresses yet. <Link to="/location" className="font-semibold text-forest hover:underline">Add one</Link>.
            </p>
          )}
          <div className="mt-3 space-y-2">
            {addresses.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold">{a.label} · {a.city} {a.pincode}</p>
                  <p className="truncate text-xs text-stone-500">{[a.house, a.street, a.landmark].filter(Boolean).join(', ')}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    title="Use this location"
                    onClick={() => {
                      setLocation({
                        label: `${a.label} · ${a.city}`, city: a.city, state: a.state,
                        pincode: a.pincode, lat: a.latitude, lng: a.longitude,
                      });
                      window.alert('Location updated.');
                    }}
                    className="rounded-lg border border-stone-300 p-2 text-stone-500 hover:border-forest hover:text-forest"
                  >
                    <MapPin size={14} />
                  </button>
                  <button
                    title="Delete address"
                    onClick={async () => {
                      await supabase.from('addresses').delete().eq('id', a.id);
                      void load();
                    }}
                    className="rounded-lg border border-red-200 p-2 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
          <h2 className="font-bold">My Reviews</h2>
          {reviews.length === 0 && <p className="mt-2 text-sm text-stone-500">No reviews written yet.</p>}
          <div className="mt-3 space-y-2">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-xl border border-stone-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold">{r.restaurant?.name ?? 'Restaurant'}</p>
                  <span className="flex items-center gap-0.5 text-sm font-bold text-gold-dark">
                    <Star size={13} fill="currentColor" /> {r.rating}
                  </span>
                </div>
                {r.comment && <p className="mt-1 text-sm text-stone-600">{r.comment}</p>}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
          <h2 className="font-bold">More</h2>
          <div className="mt-3 grid gap-2 text-sm">
            <Link to="/location" className="rounded-xl border border-stone-200 px-4 py-3 font-semibold text-stone-700 hover:border-forest hover:text-forest">Help & Support</Link>
            <details className="rounded-xl border border-stone-200 px-4 py-3">
              <summary className="cursor-pointer font-semibold text-stone-700">Privacy Policy</summary>
              <p className="mt-2 text-xs text-stone-500">
                LET&apos;S EAT stores your account details, saved addresses, bookings and wallet activity
                securely. We never sell your data. Payments happen directly at restaurants — card details
                are never collected.
              </p>
            </details>
            <details className="rounded-xl border border-stone-200 px-4 py-3">
              <summary className="cursor-pointer font-semibold text-stone-700">Terms & Conditions</summary>
              <p className="mt-2 text-xs text-stone-500">
                Seat reservations are free and confirmed only when the restaurant approves. Late
                cancellations within 2 hours of the slot may deduct Pandas. Discounts are applied at the
                restaurant counter, not online.
              </p>
            </details>
            <button
              onClick={() => { void signOut(); window.location.hash = '#/'; }}
              className="flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 font-bold text-red-600 hover:bg-red-100"
            >
              <LogOut size={16} /> Logout
            </button>
          </div>
        </section>
      </main>
      <BottomNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
