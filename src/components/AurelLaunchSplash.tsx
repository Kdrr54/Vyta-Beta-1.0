import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GlassIconReveal } from '@/components/ui/liquid-glass-logo-reveal';

interface AurelLaunchSplashProps {
  onDone: () => void;
  readyPromise?: Promise<void>;
}

const AUREL_LOGO_SRC = '/apple-touch-icon.png';

export const AurelLaunchSplash: React.FC<AurelLaunchSplashProps> = ({ onDone, readyPromise }) => {
  const [fading, setFading] = useState(false);
  const dismissedRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  const startFadeOut = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setFading(true);
    fadeTimerRef.current = window.setTimeout(() => {
      onDone();
    }, 420);
  }, [onDone]);

  const handleRevealComplete = useCallback(() => {
    if (dismissedRef.current) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minHoldMs = reduceMotion ? 500 : 380;
    const holdDone = new Promise<void>((resolve) => {
      holdTimerRef.current = window.setTimeout(resolve, minHoldMs);
    });
    const waitReady = readyPromise
      ? Promise.race([
          readyPromise,
          new Promise<void>((resolve) => window.setTimeout(resolve, 900)),
        ])
      : Promise.resolve();

    Promise.all([holdDone, waitReady]).then(() => {
      startFadeOut();
    });
  }, [startFadeOut, readyPromise]);

  // Safety timeout so the splash never blocks the app even on fallback/slow devices
  useEffect(() => {
    const safety = window.setTimeout(startFadeOut, 5400);
    return () => {
      window.clearTimeout(safety);
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (fadeTimerRef.current !== null) window.clearTimeout(fadeTimerRef.current);
    };
  }, [startFadeOut]);

  return (
    <div
      onClick={startFadeOut}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: '#000000',
        opacity: fading ? 0 : 1,
        transition: 'opacity 480ms cubic-bezier(0.22, 1, 0.36, 1)',
        pointerEvents: fading ? 'none' : 'auto',
        touchAction: 'none',
      }}
    >
      <GlassIconReveal
        logo={AUREL_LOGO_SRC}
        label="Aurel"
        look="dark"
        background="#000000"
        plateColor="#050505"
        logoColor="#FAF7F2"
        tileSize={240}
        logoScale={0.78}
        finalScale={0.95}
        loop={false}
        speed={1.05}
        replayOnClick={false}
        onComplete={handleRevealComplete}
        tuning={{
          startZoom: 1.9,
          dispersion: 1.15,
          colorBleed: 0.65,
          sheen: 1,
        }}
        style={{
          width: '100%',
          height: '100%',
        }}
      />
    </div>
  );
};

export default AurelLaunchSplash;
