import type { Restaurant } from './types';

export function haversineKm(
  lat1: number, lon1: number, lat2: number, lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function distanceLabel(r: Restaurant, loc: { lat: number; lng: number } | null): string {
  if (!loc || r.latitude == null || r.longitude == null) return '';
  const km = haversineKm(loc.lat, loc.lng, r.latitude, r.longitude);
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

/** Parses "12:00 - 23:00, all days" style hours and reports open/closed (hours are IST). */
export function isOpenNow(hours: string | null): boolean | null {
  if (!hours) return null;
  const m = hours.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  if (/closed (mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays)/i.test(hours)) {
    const dayNames = ['sundays','mondays','tuesdays','wednesdays','thursdays','fridays','saturdays'];
    const istNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const today = dayNames[istNow.getDay()];
    if (new RegExp(`closed ${today}`, 'i').test(hours)) return false;
  }
  const open = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  const close = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
  const ist = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const mins = ist.getHours() * 60 + ist.getMinutes();
  return mins >= open && mins < close;
}

export function priceTier(price: number | null): string {
  if (!price) return '₹₹';
  if (price <= 300) return '₹';
  if (price <= 700) return '₹₹';
  if (price <= 1500) return '₹₹₹';
  return '₹₹₹₹';
}

/** Same rule as cancel_booking_rpc: 0 free, 5 within 2h, 10 within 1h.
 *  Booking slots are IST wall-clock; compare against the real elapsed time regardless of device zone. */
export function latePenalty(date: string, time: string, now = new Date()): number {
  const slot = new Date(`${date}T${time}:00+05:30`);
  const minsLeft = (slot.getTime() - now.getTime()) / 60000;
  if (minsLeft <= 120 && minsLeft > 60) return 5;
  if (minsLeft <= 60 && minsLeft > 1) return 10;
  return 0;
}

export function couponDiscount(
  coupon: { discount_type: 'FLAT' | 'PERCENT'; discount_value: number; max_discount: number | null; min_bill?: number },
  gross: number
): number {
  if (coupon.min_bill != null && gross < coupon.min_bill) return 0;
  if (coupon.discount_type === 'FLAT') return Math.min(coupon.discount_value, gross);
  return Math.min(
    Math.round((gross * coupon.discount_value) / 100),
    coupon.max_discount ?? Infinity,
    gross
  );
}

export function inr(n: number): string {
  return `₹${Number(n).toLocaleString('en-IN')}`;
}
