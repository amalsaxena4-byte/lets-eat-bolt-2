import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PawPrint } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Header, NotificationDrawer } from '@/components/layout/Header';
import { BottomNav } from '@/components/layout/BottomNav';
import { EmptyState } from '@/components/ui/Shared';
import { PANDA_RUPEE_VALUE, BOOKING_REWARD_PANDAS } from '@/lib/constants';
import type { PandaTransaction } from '@/lib/types';
import { cn } from '@/lib/cn';

export default function WalletScreen() {
  const { profile } = useAuth();
  const [txs, setTxs] = useState<PandaTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (!profile) return;
    void (async () => {
      setLoading(true);
      const { data } = await supabase
        .from('panda_transactions').select('*').eq('user_id', profile.id)
        .order('created_at', { ascending: false }).limit(100);
      setTxs((data as PandaTransaction[]) ?? []);
      setLoading(false);
    })();
  }, [profile]);

  if (!profile) {
    return (
      <div className="min-h-screen">
        <Header onOpenNotifications={() => setNotifOpen(true)} />
        <main className="mx-auto max-w-2xl px-4 py-16">
          <EmptyState icon={<PawPrint size={32} />} title="Sign in to view your Panda Wallet" />
          <div className="mt-6 text-center">
            <Link to="/auth" className="rounded-xl bg-forest px-8 py-3 text-sm font-bold text-white">Sign In</Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Header onOpenNotifications={() => setNotifOpen(true)} />
      <main className="mx-auto max-w-2xl px-4 pb-28 pt-6 md:pb-12">
        <h1 className="text-2xl font-extrabold text-forest">Panda Rewards Wallet</h1>
        <div className="mt-4 rounded-3xl bg-forest p-8 text-center text-white shadow-card">
          <PawPrint size={34} className="mx-auto text-gold" />
          <p className="mt-2 text-3xl font-extrabold">{profile.panda_balance} Pandas</p>
          <p className="text-sm text-forest-100">Worth ₹{profile.panda_balance} · 1 Panda = ₹{PANDA_RUPEE_VALUE}</p>
          <p className="mt-3 text-xs text-forest-100">
            Redeem Pandas for up to 30% of your restaurant bill. Earn +{BOOKING_REWARD_PANDAS} Pandas every completed visit.
          </p>
        </div>

        <h2 className="mt-8 text-lg font-bold">Transaction History</h2>
        {loading && <p className="mt-3 text-sm text-stone-500">Loading…</p>}
        {!loading && txs.length === 0 && (
          <p className="mt-3 rounded-2xl border border-dashed border-stone-300 p-5 text-sm text-stone-500">
            No Panda activity yet. Book a table and dine to start earning.
          </p>
        )}
        <div className="mt-3 space-y-2">
          {txs.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-3.5">
              <div className="min-w-0 pr-3">
                <p className="text-sm font-semibold text-charcoal">{t.description}</p>
                <p className="text-xs text-stone-400">
                  {new Date(t.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </p>
              </div>
              <span className={cn(
                'shrink-0 text-sm font-extrabold',
                t.amount >= 0 ? 'text-emerald-600' : 'text-red-500'
              )}>
                {t.amount >= 0 ? '+' : ''}{t.amount} 🐼
              </span>
            </div>
          ))}
        </div>
      </main>
      <BottomNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
