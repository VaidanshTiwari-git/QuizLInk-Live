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
  opacityClass: string;
  animateMotion: boolean;
}> = ({ palette, opacityClass, animateMotion }) => {
  // Light and Dark modes: plain solid background, no gradient, no moving background
  if (palette.mode === 'light' || palette.mode === 'dark') {
    return (
      <div
        className={`absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none ${opacityClass}`}
        style={{ backgroundColor: palette.base }}
      />
    );
  }

  // Custom mode: smooth same-hue light-tint-to-deep-shade gradient, no moving blobs
  if (palette.mode === 'custom') {
    return (
      <div
        className={`absolute inset-0 ${opacityClass}`}
        style={{
          backgroundColor: palette.base,
          backgroundImage: palette.wash,
        }}
      />
    );
  }

  // Gradient mode: multi-colour pastel gradient with slow ~25s moving background (transform + opacity only)
  const washMotionClass = animateMotion ? 'ql-ambient-wash' : '';
  const blobAClass = animateMotion ? 'ql-ambient-blob-a' : '';
  const blobBClass = animateMotion ? 'ql-ambient-blob-b' : '';
  const blobCClass = animateMotion ? 'ql-ambient-blob-c' : '';

  return (
    <div
      className={`absolute inset-0 transition-opacity duration-[600ms] ease-out motion-reduce:transition-none ${opacityClass}`}
      style={{ backgroundColor: palette.base }}
    >
      <div
        className={`absolute -inset-[10%] ${washMotionClass}`}
        style={{ backgroundImage: palette.wash }}
      />

      <div
        className={`absolute -top-28 -left-24 w-[24rem] h-[24rem] sm:w-[38rem] sm:h-[38rem] rounded-[46%_54%_62%_38%/48%_44%_56%_52%] blur-3xl opacity-45 ${blobAClass}`}
        style={{ backgroundColor: palette.blobs[0] }}
      />
      <div
        className={`absolute top-[20%] -right-24 w-[22rem] h-[22rem] sm:w-[36rem] sm:h-[36rem] rounded-[58%_42%_48%_52%/42%_58%_42%_58%] blur-3xl opacity-45 ${blobBClass}`}
        style={{ backgroundColor: palette.blobs[1] }}
      />
      <div
        className={`absolute -bottom-28 left-[14%] w-[24rem] h-[22rem] sm:w-[38rem] sm:h-[34rem] rounded-[42%_58%_44%_56%/56%_40%_60%_44%] blur-3xl opacity-45 ${blobCClass}`}
        style={{ backgroundColor: palette.blobs[2] }}
      />

      <div className="absolute inset-0 opacity-75" style={{ backgroundImage: palette.brush }} />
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
  const { mode, customColor, effectiveReduceMotion } = useTheme();
  const location = useLocation();
  const resolvedStepKey = transitionKey || location.pathname || 'root';

  const targetPalette = useMemo(
    () => selectGradientForStep(resolvedStepKey, mode, customColor),
    [resolvedStepKey, mode, customColor]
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

    // Live colour-wheel dragging or reduced motion updates immediately with zero crossfade lag
    if (effectiveReduceMotion || (targetPalette.mode === 'custom' && prev.mode === 'custom')) {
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
  }, [targetPalette, effectiveReduceMotion]);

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

  const hasArtwork = Boolean(artworkUrl);
  const resolvedBase = customBackgroundColor || incomingPalette.base;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ql-bg-base', resolvedBase);
    root.style.setProperty('--ql-bg-wash', customBackgroundColor ? 'none' : incomingPalette.wash);
    root.style.setProperty('--ql-header-bg', incomingPalette.headerGradient);
    root.style.setProperty('--ql-card-gradient', incomingPalette.cardGradient);
    root.style.setProperty('--ql-card-border', incomingPalette.cardBorder);
    root.style.setProperty('--ql-btn-bg', incomingPalette.buttonGradient);
    root.style.setProperty('--ql-btn-hover-bg', incomingPalette.buttonHoverGradient);
    root.style.setProperty('--ql-btn-border', incomingPalette.buttonBorder);
    root.style.setProperty('--ql-btn-text', incomingPalette.buttonText);
    root.style.setProperty('--ql-footer-bg', incomingPalette.footerGradient);
    root.style.setProperty('--ql-band-hero-bg', incomingPalette.bandHeroGradient);
    root.style.setProperty('--ql-band-features-bg', incomingPalette.bandFeaturesGradient);
    root.style.setProperty('--ql-subbar-bg', incomingPalette.subbarGradient);

    return () => {
      root.style.removeProperty('--ql-bg-base');
      root.style.removeProperty('--ql-bg-wash');
      root.style.removeProperty('--ql-header-bg');
      root.style.removeProperty('--ql-card-gradient');
      root.style.removeProperty('--ql-card-border');
      root.style.removeProperty('--ql-btn-bg');
      root.style.removeProperty('--ql-btn-hover-bg');
      root.style.removeProperty('--ql-btn-border');
      root.style.removeProperty('--ql-btn-text');
      root.style.removeProperty('--ql-footer-bg');
      root.style.removeProperty('--ql-band-hero-bg');
      root.style.removeProperty('--ql-band-features-bg');
      root.style.removeProperty('--ql-subbar-bg');
    };
  }, [resolvedBase, customBackgroundColor, incomingPalette]);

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
              opacityClass="opacity-100"
              animateMotion={!effectiveReduceMotion}
            />
          )}
          <GradientLayer
            key={`curr-${incomingPalette.id}`}
            palette={incomingPalette}
            opacityClass={incomingVisible ? 'opacity-100' : 'opacity-0'}
            animateMotion={!effectiveReduceMotion}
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
