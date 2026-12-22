import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, MapPin, Navigation, Search, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useLocationContext, type SelectedLocation } from '@/context/LocationContext';
import { INDIAN_STATES } from '@/lib/constants';
import { cn } from '@/lib/cn';

const inputCls = 'w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-forest';

interface AddressDraft {
  label: string;
  fullName: string;
  house: string;
  street: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

export default function LocationScreen() {
  const { setLocation } = useLocationContext();
  const { profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'search' | 'manual'>('search');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function continueWith(loc: SelectedLocation, draft?: AddressDraft, save = false) {
    setError(null);
    setBusy(true);
    if (save && profile && draft) {
      const { error: dbErr } = await supabase.from('addresses').insert({
        label: draft.label, full_name: draft.fullName, house: draft.house,
        street: draft.street, landmark: draft.landmark || null,
        city: draft.city, state: draft.state, pincode: draft.pincode,
        latitude: loc.lat, longitude: loc.lng,
      });
      if (dbErr) { setError(dbErr.message); setBusy(false); return; }
      await refreshProfile();
    }
    setLocation(loc);
    setBusy(false);
    navigate('/', { replace: true });
  }

  function useGps() {
    setError(null);
    if (!('geolocation' in navigator)) {
      setError('This browser does not support location detection. Please search your city or enter your address manually below.');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc: SelectedLocation = {
          label: 'Current location',
          city: 'Your area',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setLocation(loc);
        setBusy(false);
        navigate('/', { replace: true });
      },
      (err) => {
        setBusy(false);
        if (err.code === err.PERMISSION_DENIED) {
          setError(
            'Location access was blocked. In this preview window the browser may not allow location sharing — please search your city below or enter your address manually. In a regular browser tab, allow the location permission prompt and try again.'
          );
        } else if (err.code === err.TIMEOUT) {
          setError('Getting your location took too long. Please try again, or search your city below.');
        } else {
          setError('Could not detect your location. Please search your city below or enter your address manually.');
        }
      },
      { timeout: 8000, maximumAge: 60000 }
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-extrabold text-forest">Select Your Location</h1>
      <p className="mt-1 text-sm text-stone-500">We show restaurants near wherever you are in India.</p>

      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>}

      <div className="mt-6 space-y-3">
        <button
          onClick={useGps}
          disabled={busy}
          className="flex w-full items-center gap-4 rounded-2xl border border-stone-200 bg-white p-5 text-left shadow-card transition hover:shadow-card-hover disabled:opacity-60"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tomato-50 text-tomato">
            {busy ? <Loader2 size={22} className="animate-spin" /> : <Navigation size={22} />}
          </span>
          <span>
            <span className="block font-semibold">Use Current Location</span>
            <span className="block text-sm text-stone-500">Allow browser access to detect where you are</span>
          </span>
        </button>
      </div>

      <div className="mt-6 flex gap-2 rounded-xl bg-white p-1 shadow-card">
        {([['search', 'Search Your Location'], ['manual', 'Enter Address Manually']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              'flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition',
              tab === key ? 'bg-forest text-white' : 'text-stone-500 hover:text-forest'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'search' && <SearchTab onPick={(loc) => void continueWith(loc)} busy={busy} />}
      {tab === 'manual' && (
        <ManualTab busy={busy} onSave={(loc, draft, save) => void continueWith(loc, draft, save)} />
      )}
    </div>
  );
}

const CITY_HINTS: Record<string, { city: string; state: string; lat: number; lng: number }> = {
  kanpur: { city: 'Kanpur', state: 'Uttar Pradesh', lat: 26.4499, lng: 80.3319 },
  lucknow: { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  delhi: { city: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  mumbai: { city: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  bengaluru: { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  bangalore: { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  chennai: { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  kolkata: { city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  hyderabad: { city: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  pune: { city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  jaipur: { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  bhopal: { city: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  ahmedabad: { city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
};

function SearchTab({ onPick, busy }: { onPick: (loc: SelectedLocation) => void; busy: boolean }) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    const pinMatch = q.match(/^[1-9][0-9]{5}$/);
    if (pinMatch) {
      onPick({ label: `PIN ${q}`, city: `PIN ${q}`, pincode: q, lat: null, lng: null });
      return;
    }
    const hint = CITY_HINTS[q.toLowerCase()];
    if (hint) {
      onPick({ label: `${hint.city}, ${hint.state}`, city: hint.city, state: hint.state, lat: hint.lat, lng: hint.lng });
      return;
    }
    onPick({ label: q, city: q, lat: null, lng: null });
  }

  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
      <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
        <Search size={16} className="text-tomato" /> Search city, area or 6-digit PIN code
      </label>
      <div className="mt-3 flex gap-2">
        <input
          value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. Kanpur, Lucknow, Mumbai or 208001"
          className={cn(inputCls, 'flex-1')}
        />
        <button
          type="submit" disabled={busy || loading}
          className="rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-dark disabled:opacity-60"
        >
          {(loading || busy) ? <Loader2 size={16} className="animate-spin" /> : 'Go'}
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {Object.entries(CITY_HINTS).slice(0, 8).map(([key, v]) => (
          <button
            key={key} type="button"
            onClick={() => onPick({ label: `${v.city}, ${v.state}`, city: v.city, state: v.state, lat: v.lat, lng: v.lng })}
            className="rounded-full border border-stone-200 bg-cream px-3 py-1.5 text-xs font-medium text-stone-600 hover:border-forest/40 hover:text-forest"
          >
            {v.city}
          </button>
        ))}
      </div>
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-forest-50 p-3 text-xs text-stone-500">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-forest" />
        Searching works everywhere in India. When a Google Places key is configured, this box also
        autocompletes addresses and PIN codes as you type.
      </p>
    </form>
  );
}

const emptyForm: AddressDraft = {
  label: 'Home', fullName: '', house: '', street: '', landmark: '',
  city: '', state: 'Uttar Pradesh', pincode: '',
};

function ManualTab({ busy, onSave }: {
  busy: boolean;
  onSave: (loc: SelectedLocation, draft: AddressDraft, save: boolean) => void;
}) {
  const { profile } = useAuth();
  const [form, setForm] = useState<AddressDraft>(emptyForm);
  const [err, setErr] = useState<string | null>(null);

  function set<K extends keyof AddressDraft>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function validate(): string | null {
    if (!form.fullName.trim()) return 'Please enter your full name.';
    if (!form.house.trim()) return 'Please enter your house / flat number.';
    if (!form.street.trim()) return 'Please enter your street / locality.';
    if (!form.city.trim()) return 'Please enter your city.';
    if (!/^[1-9][0-9]{5}$/.test(form.pincode)) return 'PIN code must be exactly 6 digits (e.g. 208001).';
    return null;
  }

  function locFrom(): SelectedLocation {
    return {
      label: `${form.label} · ${form.city}`,
      city: form.city,
      state: form.state,
      pincode: form.pincode,
      lat: null, lng: null,
    };
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = validate();
        if (v) { setErr(v); return; }
        setErr(null);
        onSave(locFrom(), form, true);
      }}
      className="mt-6 space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-card"
    >
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <input required value={form.fullName} onChange={(e) => set('fullName', e.target.value)} placeholder="Full Name" className={inputCls} />
        <input required value={form.house} onChange={(e) => set('house', e.target.value)} placeholder="House / Flat Number" className={inputCls} />
        <input required value={form.street} onChange={(e) => set('street', e.target.value)} placeholder="Street / Locality" className={cn(inputCls, 'sm:col-span-2')} />
        <input value={form.landmark} onChange={(e) => set('landmark', e.target.value)} placeholder="Landmark (optional)" className={cn(inputCls, 'sm:col-span-2')} />
        <input required value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="City" className={inputCls} />
        <select value={form.state} onChange={(e) => set('state', e.target.value)} className={inputCls}>
          {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input
          required inputMode="numeric" maxLength={6} value={form.pincode}
          onChange={(e) => set('pincode', e.target.value.replace(/\D/g, ''))}
          placeholder="6-digit PIN Code" className={inputCls}
        />
        <select value={form.label} onChange={(e) => set('label', e.target.value)} className={inputCls}>
          <option>Home</option>
          <option>Work</option>
          <option>Other</option>
        </select>
      </div>
      <div className="flex flex-col gap-2 pt-2 sm:flex-row">
        <button
          type="submit" disabled={busy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-forest py-3 font-semibold text-white hover:bg-forest-dark disabled:opacity-60"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <MapPin size={16} />}
          Save Address
        </button>
        <button
          type="button" disabled={busy}
          onClick={() => {
            const v = validate();
            if (v) { setErr(v); return; }
            setErr(null);
            onSave(locFrom(), form, false);
          }}
          className="flex-1 rounded-xl border border-forest px-5 py-3 font-semibold text-forest hover:bg-forest-50 disabled:opacity-60"
        >
          Continue
        </button>
      </div>
      {!profile && (
        <p className="text-center text-xs text-stone-400">Sign in to save addresses across devices.</p>
      )}
    </form>
  );
}
