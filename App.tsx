import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { LocationProvider, useLocationContext } from '@/context/LocationContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { SetupScreen } from '@/screens/SetupScreen';
import AuthScreen from '@/screens/AuthScreen';
import LocationScreen from '@/screens/LocationScreen';
import HomeScreen from '@/screens/HomeScreen';
import SearchScreen from '@/screens/SearchScreen';
import RestaurantDetailScreen from '@/screens/RestaurantDetailScreen';
import MyBookingsScreen from '@/screens/MyBookingsScreen';
import WalletScreen from '@/screens/WalletScreen';
import ProfileScreen from '@/screens/ProfileScreen';
import FavouritesScreen from '@/screens/FavouritesScreen';
import OwnerScreen from '@/screens/OwnerScreen';
import AdminScreen from '@/screens/AdminScreen';
import { Loader2 } from 'lucide-react';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream">
      <Loader2 size={30} className="animate-spin text-forest" />
    </div>
  );
}

function Shell() {
  const { session, loading } = useAuth();
  const { location } = useLocationContext();

  if (!isSupabaseConfigured) return <SetupScreen />;
  if (loading) return <FullPageLoader />;

  if (!session) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthScreen />} />
        <Route path="*" element={<AuthScreen />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/auth" element={<Navigate to="/" replace />} />
      <Route path="/location" element={<LocationScreen />} />
      {/* First-time users must pick a location before discovery */}
      {!location ? (
        <>
          <Route path="*" element={<LocationScreen />} />
        </>
      ) : (
        <>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/search" element={<SearchScreen />} />
          <Route path="/restaurant/:id" element={<RestaurantDetailScreen />} />
          <Route path="/bookings" element={<MyBookingsScreen />} />
          <Route path="/wallet" element={<WalletScreen />} />
          <Route path="/profile" element={<ProfileScreen />} />
          <Route path="/favourites" element={<FavouritesScreen />} />
          <Route path="/owner" element={<OwnerScreen />} />
          <Route path="/admin" element={<AdminScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <LocationProvider>
          <Shell />
        </LocationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
