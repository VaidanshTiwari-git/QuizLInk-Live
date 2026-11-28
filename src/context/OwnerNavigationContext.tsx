import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

const STORAGE_KEY = 'quizlink_owner_nav_history';

function isOwnerRoute(pathname: string): boolean {
  return pathname === '/dashboard' || pathname.startsWith('/quiz/');
}

function readStoredStack(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

function writeStoredStack(stack: string[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stack.slice(-30)));
  } catch {
    // Ignore storage errors
  }
}

interface OwnerNavigationContextValue {
  canGoBack: boolean;
  previousUrl: string;
  goBack: () => void;
}

const OwnerNavigationContext = createContext<OwnerNavigationContextValue | undefined>(undefined);

export const OwnerNavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const navType = useNavigationType();
  const [stack, setStack] = useState<string[]>(() => readStoredStack());
  const manualBackRef = useRef(false);

  useEffect(() => {
    if (!isOwnerRoute(location.pathname)) return;
    const fullUrl = `${location.pathname}${location.search}`;

    if (manualBackRef.current) {
      manualBackRef.current = false;
      return;
    }

    setStack((prev) => {
      let next = [...prev];
      const top = next[next.length - 1];
      const topPath = top ? top.split('?')[0] : '';

      if (navType === 'POP' && next.length >= 2 && next[next.length - 2]?.split('?')[0] === location.pathname) {
        next.pop();
        next[next.length - 1] = fullUrl;
      } else if (topPath === location.pathname) {
        // Same owner route updated its query params (tab/filters/search/page): preserve latest state
        if (next.length === 0) next = [fullUrl];
        else next[next.length - 1] = fullUrl;
      } else {
        next.push(fullUrl);
      }

      writeStoredStack(next);
      return next;
    });
  }, [location.pathname, location.search, navType]);

  const previousUrl = stack.length >= 2 ? stack[stack.length - 2] : '/dashboard';

  const goBack = useCallback(() => {
    if (stack.length >= 2) {
      const target = stack[stack.length - 2];
      const next = stack.slice(0, -1);
      manualBackRef.current = true;
      setStack(next);
      writeStoredStack(next);
      navigate(target);
    } else {
      navigate('/dashboard');
    }
  }, [stack, navigate]);

  return (
    <OwnerNavigationContext.Provider
      value={{
        canGoBack: stack.length >= 2,
        previousUrl,
        goBack,
      }}
    >
      {children}
    </OwnerNavigationContext.Provider>
  );
};

export function useOwnerNavigation(): OwnerNavigationContextValue {
  const ctx = useContext(OwnerNavigationContext);
  if (!ctx) {
    throw new Error('useOwnerNavigation must be used inside OwnerNavigationProvider');
  }
  return ctx;
}
