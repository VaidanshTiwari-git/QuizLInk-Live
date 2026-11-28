import React, { useCallback, useEffect, useRef, useState } from 'react';
import { hexToHsv, hsvToHex, hsvToRgb, normalizeHexColor } from '../utils/customThemeColor';

interface ColorWheelPickerProps {
  value: string;
  onChange: (hex: string) => void;
  size?: number;
  showBrightness?: boolean;
  showHexFooter?: boolean;
}

export const ColorWheelPicker: React.FC<ColorWheelPickerProps> = ({
  value,
  onChange,
  size = 164,
  showBrightness = false,
  showHexFooter = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const normalized = normalizeHexColor(value);
  const hsv = hexToHsv(normalized);

  // Draw crisp HSV hue-saturation color wheel (white at center, full hue at perimeter)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const pixelSize = Math.round(size * dpr);
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imageData = ctx.createImageData(pixelSize, pixelSize);
    const data = imageData.data;
    const center = pixelSize / 2;
    const radius = pixelSize / 2 - dpr;

    for (let y = 0; y < pixelSize; y++) {
      const dy = y - center + 0.5;
      for (let x = 0; x < pixelSize; x++) {
        const dx = x - center + 0.5;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * pixelSize + x) * 4;

        if (dist > radius + dpr) {
          data[idx + 3] = 0;
          continue;
        }

        const sat = Math.min(1, dist / radius);
        let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (angle < 0) angle += 360;

        const { r, g, b } = hsvToRgb(angle, sat, 1);
        const edgeAlpha = dist <= radius ? 255 : Math.max(0, Math.round((1 - (dist - radius) / dpr) * 255));

        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = edgeAlpha;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }, [size]);

  const pickColorAtPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const radius = rect.width / 2;
      if (radius <= 0) return;

      const dx = clientX - (rect.left + radius);
      const dy = clientY - (rect.top + radius);
      const dist = Math.sqrt(dx * dx + dy * dy);
      const sat = Math.min(1, dist / radius);

      let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (angle < 0) angle += 360;

      // When user picks directly on the bright wheel from a very dark value, jump brightness so chosen hue is visible
      const activeValue = showBrightness ? (hsv.v < 0.25 ? 1 : hsv.v) : 1;
      onChange(hsvToHex(angle, sat, activeValue));
    },
    [onChange, showBrightness, hsv.v]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on older browsers
    }
    pickColorAtPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    pickColorAtPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release errors
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let nextHue = hsv.h;
    let nextSat = hsv.s;
    if (e.key === 'ArrowRight') nextHue = (hsv.h + 10) % 360;
    else if (e.key === 'ArrowLeft') nextHue = (hsv.h + 350) % 360;
    else if (e.key === 'ArrowUp') nextSat = Math.min(1, hsv.s + 0.08);
    else if (e.key === 'ArrowDown') nextSat = Math.max(0, hsv.s - 0.08);
    else return;

    e.preventDefault();
    onChange(hsvToHex(nextHue, nextSat, showBrightness ? hsv.v : 1));
  };

  const rad = (hsv.h * Math.PI) / 180;
  const thumbRadius = (size / 2 - 2) * hsv.s;
  const thumbX = size / 2 + Math.cos(rad) * thumbRadius;
  const thumbY = size / 2 + Math.sin(rad) * thumbRadius;
  const fullBrightColor = hsvToHex(hsv.h, hsv.s, 1);

  return (
    <div className="flex flex-col items-center gap-2.5 select-none w-full">
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label="Colour wheel picker"
        aria-valuetext={normalized.toUpperCase()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        style={{ width: size, height: size, touchAction: 'none' }}
        className="relative rounded-full cursor-crosshair shadow-inner ring-1 ring-slate-300/80 dark:ring-slate-600/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 shrink-0"
      >
        <canvas
          ref={canvasRef}
          style={{ width: size, height: size }}
          className="block rounded-full pointer-events-none"
        />
        <span
          aria-hidden="true"
          style={{
            left: `${thumbX}px`,
            top: `${thumbY}px`,
            backgroundColor: normalized,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white ring-1 ring-slate-900/50 shadow-md pointer-events-none"
        />
      </div>

      {showBrightness && (
        <div className="w-full max-w-[190px] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Shade</span>
            <span className="tabular-nums">{Math.round(hsv.v * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(hsv.v * 100)}
            aria-label="Colour shade brightness"
            onChange={(e) => {
              const nextV = Number(e.target.value) / 100;
              onChange(hsvToHex(hsv.h, hsv.s, nextV));
            }}
            style={{
              background: `linear-gradient(90deg, #000000 0%, ${fullBrightColor} 100%)`,
            }}
            className="w-full h-2.5 rounded-full appearance-none cursor-pointer border border-slate-300/80 dark:border-slate-600 accent-white"
          />
        </div>
      )}

      {showHexFooter && (
        <div className="flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span
            aria-hidden="true"
            className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0"
            style={{ backgroundColor: normalized }}
          />
          <span className="font-mono uppercase tracking-wide">{normalized}</span>
        </div>
      )}
    </div>
  );
};

interface CircularColorFieldProps {
  id: string;
  label: string;
  value: string;
  hexAriaLabel: string;
  onChange: (nextHex: string) => void;
}

export const CircularColorField: React.FC<CircularColorFieldProps> = ({
  id,
  label,
  value,
  hexAriaLabel,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const displaySwatch = normalizeHexColor(value, '#1e293b');

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button
          id={id}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={`Choose ${label.toLowerCase()} from circular colour wheel`}
          className="w-11 h-11 rounded-full border-2 border-white dark:border-slate-700 ring-1 ring-slate-300 dark:ring-slate-600 shadow-xs cursor-pointer shrink-0 transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          style={{ backgroundColor: displaySwatch }}
        />
        <input
          type="text"
          aria-label={hexAriaLabel}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/35 focus:border-blue-600"
        />
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={`${label} colour wheel`}
          className="absolute left-0 top-full mt-2 z-30 w-[min(15.5rem,calc(100vw-2.5rem))] ql-card p-3.5 shadow-xl space-y-2.5"
        >
          <ColorWheelPicker
            value={displaySwatch}
            onChange={(hex) => onChange(hex)}
            size={156}
            showBrightness
            showHexFooter
          />
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-700/70">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChange('#ffffff')}
                title="Pure White"
                aria-label="Set colour to white"
                className="w-5 h-5 rounded-full bg-white border border-slate-300 shadow-2xs"
              />
              <button
                type="button"
                onClick={() => onChange('#0f172a')}
                title="Dark Slate"
                aria-label="Set colour to dark slate"
                className="w-5 h-5 rounded-full bg-slate-900 border border-slate-500 shadow-2xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ql-btn-primary px-3 py-1 text-xs font-semibold rounded-lg"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
