import { PawPrint, Plug } from 'lucide-react';

export function SetupScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-lg text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-forest text-gold shadow-card">
          <PawPrint size={32} />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-forest">LET&apos;S EAT</h1>
        <p className="mt-1 text-sm font-medium text-stone-500">Your Table. Your Taste. Your City.</p>

        <div className="mt-8 rounded-2xl bg-white p-6 text-left shadow-card">
          <div className="flex items-center gap-2">
            <Plug size={20} className="text-tomato" />
            <h2 className="font-bold text-charcoal">Connect Supabase to start</h2>
          </div>
          <p className="mt-2 text-sm text-stone-600">
            The app is built and the database schema is deployed, but this preview isn&apos;t linked to
            Supabase yet. Click the <span className="font-semibold">Connect to Supabase</span> button
            (the plug icon in the top toolbar) to link the project. All features — accounts, bookings,
            Panda wallet, coupons — will work immediately after connecting; no code changes needed.
          </p>
        </div>
      </div>
    </div>
  );
}
