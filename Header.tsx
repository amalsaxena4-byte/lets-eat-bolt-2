import { useCallback, useEffect, useState } from 'react';import { Link, useNavigate } from 'react-router-dom';
import { Bell, Heart, LogOut, MapPin, Menu, PawPrint, Shield, Store, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useLocationContext } from '@/context/LocationContext';
import { supabase as supabaseClient } from '@/lib/supabase';
import { cn } from '@/lib/cn';
import type { AppNotification } from '@/lib/types';

export function Header({ onOpenNotifications }: { onOpenNotifications: () => void }) {
  const { profile, signOut } = useAuth();
  const { location } = useLocationContext();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!profile) { setUnread(0); return; }
    void fetchUnread();
    const channel = supabaseUnreadChannel(profile.id, () => { void fetchUnread(); });
    return () => { void channel.unsubscribe(); };
  }, [profile]);

  async function fetchUnread() {
    if (!profile) return;
    const { count } = await supabaseClient
      .from('notifications').select('id', { count: 'exact', head: true })
      .eq('user_id', profile.id).eq('read', false);
    setUnread(count ?? 0);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-cream/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
        <Link to="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest text-gold">
            <PawPrint size={20} />
          </span>
          <span className="hidden text-lg font-extrabold tracking-tight text-forest sm:block">
            LET&apos;S EAT
          </span>
        </Link>

        <button
          onClick={() => navigate('/location')}
          className="flex min-w-0 items-center gap-1 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-forest/40"
        >
          <MapPin size={13} className="shrink-0 text-tomato" />
          <span className="truncate">{location ? location.label : 'Set location'}</span>
          <span className="shrink-0 font-semibold text-tomato">Change</span>
        </button>

        <div className="flex-1" />

        {profile && (
          <Link
            to="/wallet"
            title="Panda Wallet"
            className="flex items-center gap-1 rounded-full border border-gold/50 bg-gold-50 px-3 py-1.5 text-xs font-bold text-charcoal hover:bg-gold-light/30"
          >
            <PawPrint size={14} className="text-gold-dark" />
            {profile.panda_balance}
          </Link>
        )}

        <Link
          to="/favourites"
          className="hidden rounded-full p-2 text-stone-600 hover:bg-white hover:text-tomato sm:block"
          title="Favourites"
        >
          <Heart size={20} />
        </Link>

        <button
          onClick={onOpenNotifications}
          className="relative rounded-full p-2 text-stone-600 hover:bg-white"
          title="Notifications"
        >
          <Bell size={20} />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-tomato px-1 text-[10px] font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2 rounded-full p-2 text-stone-600 hover:bg-white"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-card">
              {profile ? (
                <>
                  <div className="border-b border-stone-100 px-4 py-2">
                    <p className="truncate text-sm font-semibold">{profile.username}</p>
                    <p className="text-xs text-stone-500">{profile.role}</p>
                  </div>
                  <MenuLink icon={<UserIcon size={16} />} to="/profile" label="My Profile" onGo={() => setMenuOpen(false)} />
                  <MenuLink icon={<PawPrint size={16} />} to="/wallet" label="Panda Wallet" onGo={() => setMenuOpen(false)} />
                  <MenuLink icon={<Store size={16} />} to="/owner" label="Owner Dashboard" onGo={() => setMenuOpen(false)} />
                  <MenuLink icon={<Shield size={16} />} to="/admin" label="Admin Panel" onGo={() => setMenuOpen(false)} />
                  <button
                    onClick={() => { setMenuOpen(false); void signOut(); navigate('/'); }}
                    className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <LogOut size={16} /> Logout
                  </button>
                </>
              ) : (
                <Link
                  to="/auth"
                  onClick={() => setMenuOpen(false)}
                  className="block px-4 py-2 text-sm font-semibold text-forest hover:bg-forest-50"
                >
                  Sign In / Create Account
                </Link>
              )}
            </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function MenuLink({ icon, to, label, onGo }: {
  icon: React.ReactNode; to: string; label: string; onGo: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onGo}
      className="flex items-center gap-2 px-4 py-2 text-sm text-stone-700 hover:bg-forest-50"
    >
      {icon} {label}
    </Link>
  );
}

function supabaseUnreadChannel(userId: string, onChange: () => void) {
  return supabaseClient
    .channel(`unread-${userId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, onChange)
    .subscribe();
}

export function useNotifications() {
  const { profile } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) return;
    void (async () => {
      setLoading(true);
      const { data } = await supabaseClient
        .from('notifications').select('*').eq('user_id', profile.id)
        .order('created_at', { ascending: false }).limit(50);
      setNotifications((data as AppNotification[]) ?? []);
      setLoading(false);
    })();
    const channel = supabaseClient
      .channel(`notifs-${profile.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
        (payload) => {
          setNotifications((prev) => [payload.new as AppNotification, ...prev]);
        })
      .subscribe();
    return () => { void channel.unsubscribe(); };
  }, [profile]);

  const markAllRead = useCallback(async () => {
    if (!profile) return;
    await supabaseClient
      .from('notifications').update({ read: true }).eq('user_id', profile.id).eq('read', false);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [profile]);

  return { notifications, loading, markAllRead };
}

export function NotificationDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { notifications, loading, markAllRead } = useNotifications();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute right-0 top-0 flex h-full w-full max-w-sm flex-col bg-cream shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
          <h2 className="font-bold text-forest">Notifications</h2>
          <div className="flex items-center gap-2">
            <button onClick={() => void markAllRead()} className="text-xs font-semibold text-tomato hover:underline">
              Mark all read
            </button>
            <button onClick={onClose} className="rounded-full p-1.5 hover:bg-white"><X size={18} /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {loading && <p className="p-4 text-sm text-stone-500">Loading…</p>}
          {!loading && notifications.length === 0 && (
            <p className="p-4 text-sm text-stone-500">No notifications yet.</p>
          )}
          <div className="space-y-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={cn(
                  'rounded-xl border bg-white p-3 shadow-sm',
                  n.read ? 'border-stone-100' : 'border-gold/60'
                )}
              >
                <p className="text-sm font-semibold">{n.title}</p>
                {n.body && <p className="mt-0.5 text-sm text-stone-600">{n.body}</p>}
                <p className="mt-1 text-xs text-stone-400">
                  {new Date(n.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
