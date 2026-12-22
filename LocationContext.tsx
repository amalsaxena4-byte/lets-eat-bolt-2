import {
  createContext, useContext, useState, useCallback, useMemo, type ReactNode,
} from 'react';

export interface SelectedLocation {
  label: string;
  city: string;
  state?: string;
  pincode?: string;
  lat: number | null;
  lng: number | null;
}

interface LocationContextValue {
  location: SelectedLocation | null;
  setLocation: (loc: SelectedLocation) => void;
}

const LocationContext = createContext<LocationContextValue>({
  location: null,
  setLocation: () => {},
});

export function LocationProvider({ children }: { children: ReactNode }) {
  const [location, setLocationState] = useState<SelectedLocation | null>(() => {
    try {
      const raw = localStorage.getItem('letseat_location');
      return raw ? (JSON.parse(raw) as SelectedLocation) : null;
    } catch {
      return null;
    }
  });

  const setLocation = useCallback((loc: SelectedLocation) => {
    setLocationState(loc);
    try {
      localStorage.setItem('letseat_location', JSON.stringify(loc));
    } catch { /* storage unavailable */ }
  }, []);

  const value = useMemo(() => ({ location, setLocation }), [location, setLocation]);
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocationContext() {
  return useContext(LocationContext);
}
