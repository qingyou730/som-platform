import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { GlobalLoading } from './GlobalLoading';
import { useEffect, useState, useRef } from 'react';

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, accessToken, fetchCurrentUser } = useAuthStore();
  const [isChecking, setIsChecking] = useState(true);
  const hasChecked = useRef(false);

  useEffect(() => {
    // Wait for zustand persist to rehydrate from localStorage
    const unsubFinishHydration = useAuthStore.persist.onFinishHydration(() => {
      if (hasChecked.current) return;
      hasChecked.current = true;

      const { accessToken: token, isAuthenticated: auth } = useAuthStore.getState();
      if (token && !auth) {
        fetchCurrentUser().finally(() => setIsChecking(false));
      } else {
        setIsChecking(false);
      }
    });

    // If already hydrated (e.g. component remounted), run immediately
    if (useAuthStore.persist.hasHydrated()) {
      if (hasChecked.current) return;
      hasChecked.current = true;

      if (accessToken && !isAuthenticated) {
        fetchCurrentUser().finally(() => setIsChecking(false));
      } else {
        setIsChecking(false);
      }
    }

    return () => { unsubFinishHydration(); };
  }, []);

  if (isChecking) return <GlobalLoading />;
  if (!isAuthenticated && !accessToken) return <Navigate to="/login" replace />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
