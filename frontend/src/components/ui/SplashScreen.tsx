'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';

interface SplashScreenProps {
  onComplete?: () => void;
  minDuration?: number;
}

const BOOT_STEPS = [
  'Connecting local daemon',
  'Verifying SQLite audit ledger',
  'Loading classifier v2 (offline)',
  'Arming policy perimeter',
  'Ready',
];

export default function SplashScreen({ onComplete, minDuration = 1600 }: SplashScreenProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(12);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const startTime = Date.now();
    const stepDuration = minDuration / BOOT_STEPS.length;

    const stepInterval = setInterval(() => {
      setStepIndex((prev) => (prev < BOOT_STEPS.length - 1 ? prev + 1 : prev));
    }, stepDuration);

    const progressInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      setProgress(Math.min(Math.round((elapsed / minDuration) * 100), 98));
    }, 32);

    const finishTimer = setTimeout(() => {
      setProgress(100);
      setStepIndex(BOOT_STEPS.length - 1);
      setTimeout(() => {
        setFadeOut(true);
        setTimeout(() => {
          if (onComplete) onComplete();
        }, 220);
      }, 120);
    }, minDuration);

    return () => {
      clearInterval(stepInterval);
      clearInterval(progressInterval);
      clearTimeout(finishTimer);
    };
  }, [minDuration, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[150] flex flex-col items-center justify-center bg-canvas text-ink-1 select-none transition-opacity duration-200 ${
        fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-xs px-6 flex flex-col items-center text-center space-y-6">
        {/* Flat matte logo mark */}
        <div className="size-16 rounded-xl bg-surface border border-line flex items-center justify-center overflow-hidden">
          <Image
            src="/logo.png"
            alt="SentinelAI"
            width={64}
            height={64}
            className="size-full object-cover"
            priority
          />
        </div>

        {/* Wordmark */}
        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-ink-1">
            SentinelAI
          </h1>
          <p className="text-xs font-mono text-ink-3">
            Local security console
          </p>
        </div>

        {/* Flat hardware progress bar */}
        <div className="w-full space-y-2.5">
          <div className="h-[3px] w-full bg-well rounded-full overflow-hidden">
            <div
              className="h-full bg-brand rounded-full origin-left transition-transform duration-100 ease-out"
              style={{ transform: `scaleX(${Math.min(progress, 100) / 100})` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-ink-3">
            <span className="truncate">{BOOT_STEPS[stepIndex]}</span>
            <span className="text-ink-2">{Math.min(progress, 100)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
