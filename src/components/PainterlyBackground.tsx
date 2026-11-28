import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { PainterlyPalette, selectGradientForStep } from '../utils/artBackground';

interface PainterlyBackgroundProps {
  transitionKey?: string;
  artworkUrl?: string;
  onArtworkError?: () => void;
  useDarkOverlay?: boolean;
  customBackgroundColor?: string;
}

const GradientLayer: React.FC<{
  palette: PainterlyPalette;
  mode: 'light' | 'dark';
  opacityClass: string;
}> = ({ palette, mode, opacityClass }) => {
  const variant = mode === 'dark' ? palette.dark : palette.light;

  return (
    <div
      className={`absolute inset-0 transition-opacity duration-[600ms] ease-out motion-reduce:transition-none ${opacityClass}`}
      style={{ backgroundColor: variant.base }}
    >
      {/* Watercolor base washes */}
      <div className="absolute inset-0" style={{ backgroundImage: variant.wash }} />

      {/* 3 soft organic blurred color blobs */}
      <div
        className="absolute -top-28 -left-24 w-[24rem] h-[24rem] sm:w-[38rem] sm:h-[38rem] rounded-[46%_54%_62%_38%/48%_44%_56%_52%] blur-3xl opacity-55 dark:opacity-45"
        style={{ backgroundColor: variant.blobs[0] }}
      />
      <div
        className="absolute top-[22%] -right-24 w-[22rem] h-[22rem] sm:w-[36rem] sm:h-[36rem] rounded-[58%_42%_48%_52%/42%_58%_42%_58%] blur-3xl opacity-50 dark:opacity-40"
        style={{ backgroundColor: variant.blobs[1] }}
      />
      <div
        className="absolute -bottom-28 left-[14%] w-[24rem] h-[22rem] sm:w-[38rem] sm:h-[34rem] rounded-[42%_58%_44%_56%/56%_40%_60%_44%] blur-3xl opacity-50 dark:opacity-40"
        style={{ backgroundColor: variant.blobs[2] }}
      />

      {/* Subtle painterly brushstroke texture */}
      <div className="absolute inset-0 opacity-80" style={{ backgroundImage: variant.brush }} />
    </div>
  );
};

export const PainterlyBackground: React.FC<PainterlyBackgroundProps> = ({
  transitionKey,
  artworkUrl = '',
  onArtworkError,
  useDarkOverlay = false,
  customBackgroundColor,
}) => {
  const { mode } = useTheme();
  const location = useLocation();
  const resolvedStepKey = transitionKey || location.pathname || 'root';

  // Pick a guaranteed different gradient only when resolvedStepKey changes
  const targetPalette = useMemo(
    () => selectGradientForStep(resolvedStepKey),
    [resolvedStepKey]
  );

  const [previousPalette, setPreviousPalette] = useState<PainterlyPalette | null>(null);
  const [incomingPalette, setIncomingPalette] = useState<PainterlyPalette>(targetPalette);
  const [incomingVisible, setIncomingVisible] = useState(true);
  const currentPaletteRef = useRef<PainterlyPalette>(targetPalette);
  const cleanupTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (targetPalette.id === currentPaletteRef.current.id) {
      return;
    }

    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const prev = currentPaletteRef.current;
    currentPaletteRef.current = targetPalette;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setPreviousPalette(null);
      setIncomingPalette(targetPalette);
      setIncomingVisible(true);
      return;
    }

    setPreviousPalette(prev);
    setIncomingPalette(targetPalette);
    setIncomingVisible(false);

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = window.requestAnimationFrame(() => {
        setIncomingVisible(true);
      });
    });

    cleanupTimerRef.current = window.setTimeout(() => {
      setPreviousPalette(null);
      cleanupTimerRef.current = null;
    }, 640);
  }, [targetPalette]);

  useEffect(() => {
    return () => {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const variant = mode === 'dark' ? incomingPalette.dark : incomingPalette.light;
  const hasArtwork = Boolean(artworkUrl);
  const resolvedBase = customBackgroundColor || variant.base;

  // Keep html & body background variables synchronized with the active gradient
  // and adjust glass surface opacity for readability across every palette.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ql-bg-base', resolvedBase);
    root.style.setProperty('--ql-bg-wash', customBackgroundColor ? 'none' : variant.wash);
    root.style.setProperty(
      '--ql-card-bg',
      `rgba(255, 255, 255, ${incomingPalette.light.cardOpacity})`
    );
    root.style.setProperty(
      '--ql-card-bg-dark',
      `rgba(15, 23, 42, ${incomingPalette.dark.cardOpacity})`
    );
    return () => {
      root.style.removeProperty('--ql-bg-base');
      root.style.removeProperty('--ql-bg-wash');
      root.style.removeProperty('--ql-card-bg');
      root.style.removeProperty('--ql-card-bg-dark');
    };
  }, [
    resolvedBase,
    variant.wash,
    customBackgroundColor,
    incomingPalette.light.cardOpacity,
    incomingPalette.dark.cardOpacity,
  ]);

  return (
    <div
      className="no-print fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
      style={{ backgroundColor: resolvedBase }}
      aria-hidden="true"
    >
      {!customBackgroundColor && (
        <>
          {previousPalette && (
            <GradientLayer
              key={`prev-${previousPalette.id}`}
              palette={previousPalette}
              mode={mode}
              opacityClass="opacity-100"
            />
          )}
          <GradientLayer
            key={`curr-${incomingPalette.id}`}
            palette={incomingPalette}
            mode={mode}
            opacityClass={incomingVisible ? 'opacity-100' : 'opacity-0'}
          />
        </>
      )}

      {/* Optional owner-configured background artwork with readability overlay */}
      {hasArtwork && (
        <>
          <img
            src={artworkUrl}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            onError={onArtworkError}
            className="absolute inset-0 w-full h-full object-cover max-w-none"
          />
          <div
            className={`absolute inset-0 backdrop-blur-[2px] ${
              useDarkOverlay ? 'bg-slate-950/55' : 'bg-white/60 dark:bg-slate-950/60'
            }`}
          />
        </>
      )}
    </div>
  );
};
