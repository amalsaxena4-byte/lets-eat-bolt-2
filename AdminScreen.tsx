import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, Plus, Shield, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { EmptyState, StatusBadge } from '@/components/ui/Shared';
import type { Coupon, Restaurant, ReviewReport } from '@/lib/types';
import { cn } from '@/lib/cn';

const inputCls = 'w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-forest';

export default function AdminScreen() {
  const { profile, loading } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [tab, setTab] = useState<'metrics' | 'verify' | 'coupons' | 'reports'>('metrics');

  if (loading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-stone-400" /></div>;

  if (!profile || profile.role !== 'ADMIN') {
    return (
      <div className="min-h-screen">
        <Header onOpenNotifications={() => setNotifOpen(true)} />
        <main className="mx-auto max-w-2xl px-4 py-16">
          <EmptyState
            icon={<Shield size={32} />} title="Admin access only"
            subtitle="This panel is restricted to platform administrators. The very first account created becomes the admin."
          />
          <div className="mt-6 text-center">
            <Link to="/" className="rounded-xl bg-forest px-8 py-3 text-sm font-bold text-white">Back Home</Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 md:pb-12">
        <h1 className="text-2xl font-extrabold text-forest">Admin Panel</h1>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          {([['metrics', 'Metrics'], ['verify', 'Verification Queue'], ['coupons', 'Coupons'], ['reports', 'Reported Reviews']] as const).map(([key, label]) => (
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

        {tab === 'metrics' && <Metrics />}
        {tab === 'verify' && <VerifyQueue />}
        {tab === 'coupons' && <CouponManager />}
        {tab === 'reports' && <ReportedReviews />}
      </main>
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}

function Metrics() {
  const [stats, setStats] = useState<{ users: number; restaurants: number; cities: number; bookings: Record<string, number>; pandasIssued: number; pandasRedeemed: number } | null>(null);

  useEffect(() => {
    void (async () => {
      const [users, rests, bookings, tx] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('restaurants').select('city, verification_status', { count: 'exact', head: true }),
        supabase.from('bookings').select('status'),
        supabase.from('panda_transactions').select('amount'),
      ]);
      const byStatus: Record<string, number> = {};
      ((bookings.data ?? []) as { status: string }[]).forEach((b) => { byStatus[b.status] = (byStatus[b.status] ?? 0) + 1; });
      const amounts = ((tx.data ?? []) as { amount: number }[]).map((t) => t.amount);
      const cities = new Set(((rests.data ?? []) as { city: string | null }[]).map((r) => r.city).filter(Boolean));
      setStats({
        users: users.count ?? 0,
        restaurants: rests.count ?? 0,
        cities: cities.size,
        bookings: byStatus,
        pandasIssued: amounts.filter((a) => a > 0).reduce((s, a) => s + a, 0),
        pandasRedeemed: -amounts.filter((a) => a < 0).reduce((s, a) => s + a, 0),
      });
    })();
  }, []);

  if (!stats) return <Loader2 className="mt-8 animate-spin text-stone-400" />;
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard label="Total Users" value={stats.users} />
      <StatCard label="Restaurants" value={stats.restaurants} />
      <StatCard label="Cities Covered" value={stats.cities} />
      {Object.entries(stats.bookings).map(([status, count]) => (
        <StatCard key={status} label={`Bookings: ${status}`} value={count} />
      ))}
      <StatCard label="Pandas Issued" value={`🐼 ${stats.pandasIssued}`} />
      <StatCard label="Pandas Redeemed" value={`🐼 ${stats.pandasRedeemed}`} />
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
      <p className="text-xs font-bold uppercase tracking-wide text-stone-400">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-forest">{value}</p>
    </div>
  );
}

function VerifyQueue() {
  const [rows, setRows] = useState<Restaurant[]>([]);
  const [pending, setPending] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('restaurants').select('*')
      .eq('verification_status', pending ? 'PENDING' : 'VERIFIED')
      .order('created_at', { ascending: false }).limit(100);
    setRows((data as Restaurant[]) ?? []);
  }, [pending]);

  useEffect(() => { void load(); }, [load]);

  async function set(r: Restaurant, status: Restaurant['verification_status']) {
    await supabase.from('restaurants').update({ verification_status: status }).eq('id', r.id);
    void load();
  }

  return (
    <div className="mt-6">
      <div className="flex gap-2">
        <button onClick={() => setPending(true)} className={cn('rounded-full border px-4 py-1.5 text-sm font-semibold', pending ? 'border-forest bg-forest text-white' : 'border-stone-300 bg-white')}>Pending</button>
        <button onClick={() => setPending(false)} className={cn('rounded-full border px-4 py-1.5 text-sm font-semibold', !pending ? 'border-forest bg-forest text-white' : 'border-stone-300 bg-white')}>Verified</button>
      </div>
      <div className="mt-4 space-y-3">
        {rows.map((r) => (
          <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold">{r.name} <StatusBadge status={r.verification_status} /></p>
                <p className="text-sm text-stone-500">
                  {[r.address_line, r.area, r.city, r.state, r.pincode].filter(Boolean).join(', ')}
                  {r.phone ? ` · ${r.phone}` : ''}
                </p>
                <p className="text-xs text-stone-400">Source: {r.source} · Cuisines: {r.cuisines.join(', ') || '—'}</p>
              </div>
              {r.verification_status === 'PENDING' && (
                <div className="flex gap-2">
                  <button onClick={() => void set(r, 'VERIFIED')} className="flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                    <Check size={14} /> Approve
                  </button>
                  <button onClick={() => void set(r, 'REJECTED')} className="flex items-center gap-1 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50">
                    <X size={14} /> Reject
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="rounded-2xl border border-dashed border-stone-300 p-5 text-sm text-stone-500">
            Nothing here right now.
          </p>
        )}
      </div>
    </div>
  );
}

function CouponManager() {
  const [rows, setRows] = useState<Coupon[]>([]);
  const [form, setForm] = useState({ code: '', discount_type: 'FLAT' as 'FLAT' | 'PERCENT', discount_value: '', max_discount: '', min_bill: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('coupons').select('*').order('code');
    setRows((data as Coupon[]) ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create() {
    setBusy(true); setError(null);
    const { error: err } = await supabase.from('coupons').insert({
      code: form.code.toUpperCase(),
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      max_discount: form.max_discount ? Number(form.max_discount) : null,
      min_bill: form.min_bill ? Number(form.min_bill) : 0,
      active: true,
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    setForm({ code: '', discount_type: 'FLAT', discount_value: '', max_discount: '', min_bill: '' });
    void load();
  }

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
        <h2 className="font-bold">Create Coupon</h2>
        <div className="mt-3 space-y-2.5">
          <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="CODE" className={cn(inputCls, 'font-bold uppercase')} />
          <select value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value as 'FLAT' | 'PERCENT' })} className={inputCls}>
            <option value="FLAT">Flat ₹ off</option>
            <option value="PERCENT">% off</option>
          </select>
          <input value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value.replace(/[^0-9.]/g, '') })} placeholder={form.discount_type === 'FLAT' ? '₹ off' : '% off'} className={inputCls} />
          {form.discount_type === 'PERCENT' && (
            <input value={form.max_discount} onChange={(e) => setForm({ ...form, max_discount: e.target.value.replace(/\D/g, '') })} placeholder="Max discount (₹)" className={inputCls} />
          )}
          <input value={form.min_bill} onChange={(e) => setForm({ ...form, min_bill: e.target.value.replace(/\D/g, '') })} placeholder="Minimum bill (₹)" className={inputCls} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button onClick={() => void create()} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-2.5 text-sm font-bold text-white hover:bg-forest-dark disabled:opacity-60">
            <Plus size={15} /> Create Coupon
          </button>
        </div>
      </div>
      <div className="space-y-2.5">
        {rows.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
            <div>
              <p className="font-extrabold">{c.code}</p>
              <p className="text-xs text-stone-500">
                {c.discount_type === 'FLAT' ? `Flat ₹${Number(c.discount_value)} off` : `${Number(c.discount_value)}% off${c.max_discount ? ` up to ₹${Number(c.max_discount)}` : ''}`}
                {' · min bill ₹'}{Number(c.min_bill)}
              </p>
            </div>
            <button
              onClick={async () => {
                await supabase.from('coupons').update({ active: !c.active }).eq('id', c.id);
                void load();
              }}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-bold',
                c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'
              )}
            >
              {c.active ? 'Active' : 'Inactive'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportedReviews() {
  const [reports, setReports] = useState<(ReviewReport & { reviews: { comment: string | null; rating: number } | null })[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('review_reports').select('*, reviews(comment, rating)')
      .eq('status', 'OPEN').order('created_at', { ascending: false }).limit(50);
    setReports((data as typeof reports) ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function resolve(r: ReviewReport, remove: boolean) {
    if (remove) await supabase.from('reviews').delete().eq('id', r.review_id);
    await supabase.from('review_reports').update({ status: 'RESOLVED' }).eq('id', r.id);
    void load();
  }

  return (
    <div className="mt-6 space-y-3">
      {reports.map((r) => (
        <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
          <p className="text-sm"><span className="font-bold">Reason:</span> {r.reason}</p>
          <p className="mt-1 text-sm text-stone-500">Review: “{r.reviews?.comment ?? '(no comment)'}” · {r.reviews?.rating}★</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => void resolve(r, true)} className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700">Remove Review</button>
            <button onClick={() => void resolve(r, false)} className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold">Dismiss</button>
          </div>
        </div>
      ))}
      {reports.length === 0 && (
        <p className="rounded-2xl border border-dashed border-stone-300 p-5 text-sm text-stone-500">No open reports.</p>
      )}
    </div>
  );
}
