import React, { useEffect, useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import { getVisitArtPalette } from '../utils/artBackground';

interface PainterlyBackgroundProps {
  artworkUrl?: string;
  onArtworkError?: () => void;
  useDarkOverlay?: boolean;
  customBackgroundColor?: string;
}

export const PainterlyBackground: React.FC<PainterlyBackgroundProps> = ({
  artworkUrl = '',
  onArtworkError,
  useDarkOverlay = false,
  customBackgroundColor,
}) => {
  const { mode } = useTheme();
  const palette = useMemo(() => getVisitArtPalette(), []);
  const variant = mode === 'dark' ? palette.dark : palette.light;
  const hasArtwork = Boolean(artworkUrl);
  const resolvedBase = customBackgroundColor || variant.base;

  // Keep html & body background variables synchronized with the visit palette
  // so elastic overscroll and all edges never reveal plain white strips.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ql-bg-base', resolvedBase);
    root.style.setProperty(
      '--ql-bg-wash',
      customBackgroundColor ? 'none' : variant.wash
    );
    return () => {
      root.style.removeProperty('--ql-bg-base');
      root.style.removeProperty('--ql-bg-wash');
    };
  }, [resolvedBase, variant.wash, customBackgroundColor]);

  return (
    <div
      className="no-print fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none transition-colors duration-500"
      style={{ backgroundColor: resolvedBase }}
      aria-hidden="true"
    >
      {!customBackgroundColor && (
        <>
          {/* Watercolor base washes */}
          <div
            className="absolute inset-0"
            style={{ backgroundImage: variant.wash }}
          />

          {/* Soft organic watercolor blobs */}
          <div
            className="absolute -top-28 -left-24 w-[24rem] h-[24rem] sm:w-[38rem] sm:h-[38rem] rounded-[46%_54%_62%_38%/48%_44%_56%_52%] blur-3xl opacity-55 dark:opacity-45"
            style={{ backgroundColor: variant.blobs[0] }}
          />
          <div
            className="absolute -top-20 -right-24 w-[22rem] h-[22rem] sm:w-[36rem] sm:h-[36rem] rounded-[58%_42%_48%_52%/42%_58%_42%_58%] blur-3xl opacity-55 dark:opacity-40"
            style={{ backgroundColor: variant.blobs[1] }}
          />
          <div
            className="absolute top-[34%] left-[12%] sm:left-[22%] w-[20rem] h-[18rem] sm:w-[34rem] sm:h-[28rem] rounded-[60%_40%_55%_45%/52%_60%_40%_48%] blur-3xl opacity-45 dark:opacity-35"
            style={{ backgroundColor: variant.blobs[2] }}
          />
          <div
            className="absolute -bottom-28 -left-20 w-[22rem] h-[20rem] sm:w-[36rem] sm:h-[34rem] rounded-[42%_58%_44%_56%/56%_40%_60%_44%] blur-3xl opacity-50 dark:opacity-40"
            style={{ backgroundColor: variant.blobs[3] }}
          />
          <div
            className="absolute -bottom-24 -right-16 w-[24rem] h-[22rem] sm:w-[38rem] sm:h-[34rem] rounded-[52%_48%_40%_60%/46%_54%_46%_54%] blur-3xl opacity-50 dark:opacity-40"
            style={{ backgroundColor: variant.blobs[4] }}
          />

          {/* Subtle painterly brushstroke texture */}
          <div
            className="absolute inset-0 opacity-85"
            style={{ backgroundImage: variant.brush }}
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
              useDarkOverlay
                ? 'bg-slate-950/55'
                : 'bg-white/60 dark:bg-slate-950/60'
            }`}
          />
        </>
      )}
    </div>
  );
};
