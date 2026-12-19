'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import Image from 'next/image';

interface NavigationContextType {
  isNavigating: boolean;
  destination: string | null;
  startNavigation: (href: string, title?: string) => void;
}

const NavigationContext = createContext<NavigationContextType>({
  isNavigating: false,
  destination: null,
  startNavigation: () => {},
});

export const useNavigationLoader = () => useContext(NavigationContext);

const routeDescriptions: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Home', subtitle: 'Loading runtime overview' },
  '/vault': { title: 'Backup vault', subtitle: 'Reading encrypted snapshots' },
  '/audit-logs': { title: 'Log & audit', subtitle: 'Checking hash-chained ledger' },
  '/lab': { title: 'Test lab', subtitle: 'Preparing verification matrix' },
  '/settings': { title: 'Settings', subtitle: 'Loading local preferences' },
};

export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isNavigating, setIsNavigating] = useState(false);
  const [targetPath, setTargetPath] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const animIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startNavigation = (href: string) => {
    if (href === pathname) return;

    if (timerRef.current) clearTimeout(timerRef.current);
    if (animIntervalRef.current) clearInterval(animIntervalRef.current);

    setTargetPath(href);
    setIsNavigating(true);
    setProgress(18);

    const startTime = Date.now();
    const duration = 550; // Crisp, responsive transition (never sluggish)

    animIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      setProgress(Math.min(Math.round((elapsed / duration) * 100), 96));
    }, 24);

    timerRef.current = setTimeout(() => {
      setProgress(100);
      setTimeout(() => {
        setIsNavigating(false);
        setTargetPath(null);
        setProgress(0);
      }, 120);
      if (animIntervalRef.current) clearInterval(animIntervalRef.current);
    }, duration);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (animIntervalRef.current) clearInterval(animIntervalRef.current);
    };
  }, []);

  const routeInfo = (targetPath && routeDescriptions[targetPath]) ||
    routeDescriptions[pathname] || {
      title: 'Loading',
      subtitle: 'Synchronizing state',
    };

  return (
    <NavigationContext.Provider value={{ isNavigating, destination: targetPath, startNavigation }}>
      {children}

      {isNavigating && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-canvas/95 select-none transition-opacity duration-150"
        >
          {/* Thin top rail progress bar */}
          <div className="fixed top-0 left-0 right-0 h-[2px] bg-well">
            <div
              className="h-full bg-brand origin-left transition-transform duration-75 ease-out"
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>

          <div className="w-full max-w-xs px-6 flex flex-col items-center text-center space-y-4">
            <div className="size-12 rounded-xl bg-surface border border-line flex items-center justify-center overflow-hidden">
              <Image
                src="/logo.png"
                alt="SentinelAI"
                width={48}
                height={48}
                className="size-full object-cover"
                priority
              />
            </div>

            <div className="space-y-1">
              <h2 className="text-sm font-medium text-ink-1">{routeInfo.title}</h2>
              <p className="text-[11px] font-mono text-ink-3">{routeInfo.subtitle}</p>
            </div>

            <div className="w-40 h-[2px] bg-well rounded-full overflow-hidden">
              <div
                className="h-full bg-brand origin-left transition-transform duration-75 ease-out"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>
          </div>
        </div>
      )}
    </NavigationContext.Provider>
  );
}
