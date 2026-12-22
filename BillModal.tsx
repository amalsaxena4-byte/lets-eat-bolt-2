import { useEffect, useMemo, useState } from 'react';
import { Loader2, Ticket, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { BillRequest, Booking, Coupon, Restaurant } from '@/lib/types';
import { couponDiscount, inr } from '@/lib/format';
import { PANDA_REDEMPTION_CAP, PANDA_RUPEE_VALUE, BOOKING_REWARD_PANDAS } from '@/lib/constants';
import { cn } from '@/lib/cn';

export function BillModal({ booking, onClose, onSettled }: {
  booking: Booking & { restaurant: Restaurant | null; bill: BillRequest | null };
  onClose: () => void;
  onSettled: () => void;
}) {
  const { profile, refreshProfile } = useAuth();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [pandas, setPandas] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ net: number; couponDisc: number; pandasUsed: number } | null>(null);

  const bill = booking.bill;
  const gross = bill ? Number(bill.gross_amount) : 0;

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from('coupons').select('*').eq('active', true).order('min_bill');
      setCoupons((data as Coupon[]) ?? []);
    })();
  }, []);

  const couponDisc = appliedCoupon ? couponDiscount(appliedCoupon, gross) : 0;
  const afterCoupon = gross - couponDisc;
  const maxPandas = Math.min(profile?.panda_balance ?? 0, Math.floor(afterCoupon * PANDA_REDEMPTION_CAP));
  const pandaDisc = Math.min(pandas, maxPandas) * PANDA_RUPEE_VALUE;
  const net = afterCoupon - pandaDisc;

  function pickCoupon(c: Coupon | null) {
    setError(null);
    if (c && gross < c.min_bill) { setError(`This coupon needs a minimum bill of ${inr(c.min_bill)}.`); return; }
    setAppliedCoupon(c);
    setCouponInput(c ? c.code : '');
  }

  function tryApplyTyped() {
    const c = coupons.find((x) => x.code.toUpperCase() === couponInput.trim().toUpperCase());
    if (!c) { setError('Unknown coupon code.'); setAppliedCoupon(null); return; }
    pickCoupon(c);
  }

  async function settle() {
    setBusy(true); setError(null);
    const { data, error: err } = await supabase.rpc('settle_bill_rpc', {
      p_booking_id: booking.id,
      p_coupon_code: appliedCoupon?.code ?? null,
      p_panda_redeemed: Math.min(pandas, maxPandas),
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    await refreshProfile();
    const r = (data ?? {}) as { net_amount: number; coupon_discount: number; panda_redeemed: number };
    setReceipt({ net: r.net_amount, couponDisc: r.coupon_discount, pandasUsed: r.panda_redeemed });
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative mx-auto my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-card-hover">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full p-1.5 text-stone-400 hover:bg-stone-100">
          <X size={18} />
        </button>

        {receipt ? (
          <div className="py-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <Ticket size={26} />
            </div>
            <h3 className="mt-3 text-xl font-extrabold text-forest">Final Bill Receipt</h3>
            <p className="text-sm text-stone-500">{booking.restaurant?.name} · {booking.booking_code}</p>
            <div className="mt-4 space-y-1.5 rounded-2xl border border-stone-200 bg-cream p-4 text-left text-sm">
              <Row label="Gross Bill" value={inr(gross)} />
              <Row label="Coupon Discount" value={`- ${inr(receipt.couponDisc)}`} green />
              <Row label={`Panda Discount (${receipt.pandasUsed} × ₹${PANDA_RUPEE_VALUE})`} value={`- ${inr(receipt.pandasUsed)}`} green />
              <div className="mt-2 flex justify-between border-t border-stone-200 pt-2 text-base font-extrabold">
                <span>Final Payable at Restaurant</span><span>{inr(receipt.net)}</span>
              </div>
            </div>
            <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
              Paid directly at the restaurant counter. +{BOOKING_REWARD_PANDAS} 🐼 Pandas credited!
            </p>
            <button onClick={() => { onSettled(); onClose(); }} className="mt-4 w-full rounded-xl bg-forest py-3 font-bold text-white">Done</button>
          </div>
        ) : (
          <>
            <h3 className="text-lg font-extrabold">Your Bill & Discounts</h3>
            <p className="text-sm text-stone-500">{booking.restaurant?.name} · {booking.booking_code}</p>

            <div className="mt-3 rounded-xl bg-forest px-4 py-3 text-center text-white">
              <p className="text-xs text-forest-100">Your Available Balance</p>
              <p className="text-xl font-extrabold">🐼 {profile?.panda_balance ?? 0} Pandas (Worth {inr(profile?.panda_balance ?? 0)})</p>
            </div>

            <div className="mt-4 space-y-1.5 rounded-2xl border border-stone-200 bg-cream p-4 text-sm">
              <Row label="Gross Bill" value={inr(gross)} />
              <Row label="Coupon Discount" value={couponDisc ? `- ${inr(couponDisc)}` : '—'} green={couponDisc > 0} />
              <Row label={`Panda Discount (${Math.min(pandas, maxPandas)} × ₹${PANDA_RUPEE_VALUE})`} value={pandaDisc ? `- ${inr(pandaDisc)}` : '—'} green={pandaDisc > 0} />
              <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-extrabold">
                <span>Final Payable at Restaurant</span><span>{inr(net)}</span>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-stone-200 p-4">
              <p className="text-sm font-bold">Box 1 — Apply Coupon</p>
              <div className="mt-2 flex gap-2">
                <input
                  value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code" disabled={!!appliedCoupon}
                  className="w-full flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm uppercase outline-none focus:border-forest disabled:bg-stone-100"
                />
                {appliedCoupon ? (
                  <button onClick={() => pickCoupon(null)} className="rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50">Remove</button>
                ) : (
                  <button onClick={tryApplyTyped} className="rounded-xl bg-forest px-4 text-sm font-bold text-white hover:bg-forest-dark">Apply</button>
                )}
              </div>
              <p className="mt-2 text-xs font-semibold text-stone-400">View Available Coupons:</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {coupons.map((c) => (
                  <button
                    key={c.id} onClick={() => pickCoupon(c)} disabled={!!appliedCoupon}
                    title={c.description ?? c.code}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs font-bold transition',
                      appliedCoupon?.code === c.code
                        ? 'border-forest bg-forest text-white'
                        : 'border-gold/60 bg-gold-50 text-charcoal hover:border-gold'
                    )}
                  >
                    {c.code}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-stone-200 p-4">
              <p className="text-sm font-bold">Box 2 — Apply Pandas</p>
              <p className="text-xs text-stone-500">Up to 30% of the bill (max {maxPandas} Pandas from your balance).</p>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="range" min={0} max={maxPandas} value={Math.min(pandas, maxPandas)}
                  onChange={(e) => setPandas(Number(e.target.value))}
                  className="h-2 flex-1 accent-tomato" disabled={maxPandas === 0}
                />
                <input
                  type="number" min={0} max={maxPandas} value={Math.min(pandas, maxPandas)}
                  onChange={(e) => setPandas(Math.max(0, Math.min(Number(e.target.value), maxPandas)))}
                  className="w-24 rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-forest"
                />
              </div>
              <p className="mt-1 text-sm font-semibold text-emerald-700">Saving: -{inr(pandaDisc)}</p>
            </div>

            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

            <button
              onClick={() => void settle()} disabled={busy}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-3.5 font-extrabold text-white hover:bg-forest-dark disabled:opacity-60"
            >
              {busy ? <Loader2 size={17} className="animate-spin" /> : <Ticket size={17} />}
              Confirm Discounts & Generate Bill Pass
            </button>
            <p className="mt-2 text-center text-xs text-stone-400">
              Pay the final amount directly at the restaurant. No online payment.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-stone-500">{label}</span>
      <span className={cn('font-semibold', green ? 'text-emerald-600' : 'text-charcoal')}>{value}</span>
    </div>
  );
}
