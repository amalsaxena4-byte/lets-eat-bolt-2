import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, PawPrint } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';

type Mode = 'signin' | 'signup';

export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin');
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-forest text-gold shadow-card">
            <PawPrint size={32} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-forest">LET&apos;S EAT</h1>
          <p className="mt-1 text-sm font-medium text-stone-500">Your Table. Your Taste. Your City.</p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-card sm:p-8">
          {mode === 'signin' ? <SignIn switchMode={() => setMode('signup')} /> : <SignUp switchMode={() => setMode('signin')} />}
        </div>
      </div>
    </div>
  );
}

function SubmitButton({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-3 font-semibold text-white transition hover:bg-forest-dark disabled:opacity-60"
    >
      {loading && <Loader2 size={18} className="animate-spin" />}
      {children}
    </button>
  );
}

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{message}</p>;
}

function PasswordInput({
  value, onChange, placeholder,
}: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-stone-300 px-4 py-2.5 pr-11 text-sm outline-none focus:border-forest"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
        tabIndex={-1}
      >
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-forest';

function SignIn({ switchMode }: { switchMode: () => void }) {
  const { refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) { setError(err.message === 'Invalid login credentials' ? 'Incorrect email or password.' : err.message); setLoading(false); return; }
    await refreshProfile();
    navigate('/');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-xl font-bold text-charcoal">Sign In</h2>
      <FieldError message={error} />
      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={inputCls} />
      <PasswordInput value={password} onChange={setPassword} placeholder="Password" />
      <button type="button" onClick={() => handleForgot(email, setError)} className="text-xs font-semibold text-tomato hover:underline">
        Forgot Password?
      </button>
      <SubmitButton loading={loading}>Sign In</SubmitButton>
      <p className="text-center text-sm text-stone-500">
        New here?{' '}
        <button type="button" onClick={switchMode} className="font-semibold text-forest hover:underline">Create Account</button>
      </p>
    </form>
  );
}

async function handleForgot(email: string, setError: (m: string | null) => void) {
  if (!email) { setError('Enter your email above first, then tap Forgot Password.'); return; }
  const { error: err } = await supabase.auth.resetPasswordForEmail(email);
  setError(err ? err.message : 'Password reset email sent. Check your inbox.');
}

function SignUp({ switchMode }: { switchMode: () => void }) {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState<'USER' | 'OWNER'>('USER');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[1-9][0-9]{9}$/.test(phone)) { setError('Enter a valid 10-digit Indian mobile number.'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    const { error: err } = await supabase.auth.signUp({
      email, password,
      options: { data: { username, phone: `+91${phone}`, role } },
    });
    if (err) {
      setError(err.message.includes('already registered') ? 'This email is already registered. Please sign in.' : err.message);
      setLoading(false);
      return;
    }
    navigate('/location');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-xl font-bold text-charcoal">Create Account</h2>
      <FieldError message={error} />
      <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" className={inputCls} />
      <div className="flex items-center gap-2">
        <span className="rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 text-sm font-semibold text-stone-600">+91</span>
        <input
          required inputMode="numeric" maxLength={10} value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
          placeholder="10-digit mobile number" className={cn(inputCls, 'flex-1')}
        />
      </div>
      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={inputCls} />
      <PasswordInput value={password} onChange={setPassword} placeholder="Password" />
      <PasswordInput value={confirm} onChange={setConfirm} placeholder="Confirm Password" />
      <div className="flex gap-2">
        {(['USER', 'OWNER'] as const).map((r) => (
          <button
            key={r} type="button" onClick={() => setRole(r)}
            className={cn(
              'flex-1 rounded-xl border px-3 py-2 text-sm font-semibold',
              role === r ? 'border-forest bg-forest-50 text-forest' : 'border-stone-300 text-stone-500'
            )}
          >
            {r === 'USER' ? 'I am a Diner' : 'I own a Restaurant'}
          </button>
        ))}
      </div>
      <SubmitButton loading={loading}>Create Account</SubmitButton>
      <p className="text-center text-sm text-stone-500">
        Already have an account?{' '}
        <button type="button" onClick={switchMode} className="font-semibold text-forest hover:underline">Sign In</button>
      </p>
    </form>
  );
}
