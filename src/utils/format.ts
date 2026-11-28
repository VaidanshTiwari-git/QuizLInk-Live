import { DeviceInfo } from '../types/quiz';

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 254;
}

export function isValidPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^\+?[0-9]{7,15}$/.test(cleaned);
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidHttpsUrl(url: string, allowEmpty = true): boolean {
  const trimmed = url.trim();
  if (!trimmed) return allowEmpty;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

const SAFE_RASTER_DATA_URL_REGEX = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeImageSource(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (SAFE_RASTER_DATA_URL_REGEX.test(trimmed)) {
    return trimmed.length <= 420_000;
  }
  return isSafeHttpUrl(trimmed);
}

export function normalizeImageUrl(rawUrl: string, depth = 0): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (SAFE_RASTER_DATA_URL_REGEX.test(trimmed)) {
    return trimmed.length <= 420_000 ? trimmed : '';
  }
  if (!isSafeHttpUrl(trimmed)) return '';

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    // Extract direct image URL from Google Images /imgres?...&imgurl=... links
    if (
      depth < 2 &&
      /^(?:[a-z0-9-]+\.)?google\.[a-z.]+$/i.test(host) &&
      parsed.pathname.replace(/\/+$/, '') === '/imgres'
    ) {
      const rawImgParam = parsed.searchParams.get('imgurl');
      if (rawImgParam) {
        let candidate = rawImgParam.trim();
        if (!isSafeHttpUrl(candidate) && /^https?%3A/i.test(candidate)) {
          try {
            candidate = decodeURIComponent(candidate).trim();
          } catch {
            // Leave candidate as-is if malformed encoding
          }
        }
        if (isSafeHttpUrl(candidate)) {
          return normalizeImageUrl(candidate, depth + 1);
        }
      }
    }

    if (host === 'drive.google.com') {
      // Handle /file/d/<ID>/view...
      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (fileMatch?.[1]) {
        return `https://drive.google.com/uc?export=view&id=${fileMatch[1]}`;
      }
      // Handle /open?id=<ID> or /uc?id=<ID>
      const idParam = parsed.searchParams.get('id');
      if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
        return `https://drive.google.com/uc?export=view&id=${idParam}`;
      }
    }
    return trimmed;
  } catch {
    return '';
  }
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m ${secs}s`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDateTime(date: Date | null | undefined): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function toDateTimeLocalValue(date: Date | null): string {
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}

export function fromDateTimeLocalValue(val: string): Date | null {
  if (!val) return null;
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parseUserAgent(ua: string): DeviceInfo {
  let browser = 'Unknown Browser';
  let os = 'Unknown OS';

  if (/Edg\//.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//.test(ua) && !/Chromium\//.test(ua)) browser = 'Google Chrome';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';

  if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  return { browser, os, userAgent: ua.slice(0, 300) };
}

export function getReadableTextColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  if (hex.length !== 6 && hex.length !== 3) return '#ffffff';
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  // Relative luminance WCAG formula
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#0f172a' : '#ffffff';
}

export function isDarkBackground(hexColor: string): boolean {
  return getReadableTextColor(hexColor) === '#ffffff';
}
