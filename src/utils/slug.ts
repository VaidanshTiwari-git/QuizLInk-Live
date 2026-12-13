export const PUBLIC_APP_URL = 'https://quiz-link-live.vercel.app';
export const PUBLIC_DISPLAY_HOST = 'quiz-link-live.vercel.app';

export const MAX_SLUG_LENGTH = 40;
export const MIN_SLUG_LENGTH = 2;

export const RESERVED_SLUGS = new Set([
  'admin',
  'dashboard',
  'api',
  'login',
  'verify',
  'q',
  'quiz',
  'quizzes',
  'preview',
  '404',
  'auth',
  'account',
  'settings',
  'logout',
  'signin',
  'signup',
  'register',
  'static',
  'assets',
  'join',
]);

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generateRandomSlugCode(length = 6): string {
  const safeLen = Math.max(MIN_SLUG_LENGTH, Math.min(MAX_SLUG_LENGTH, length));
  let result = '';
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(safeLen);
    cryptoObj.getRandomValues(bytes);
    for (let i = 0; i < safeLen; i++) {
      result += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < safeLen; i++) {
      result += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  }
  return RESERVED_SLUGS.has(result) ? `${result.slice(0, safeLen - 1)}9` : result;
}

export function formatPublicQuizUrl(slug: string, includeProtocol = true): string {
  const cleanSlug = (slug || '').trim().replace(/^\/+/, '');
  const base = includeProtocol ? PUBLIC_APP_URL : PUBLIC_DISPLAY_HOST;
  return cleanSlug ? `${base}/${cleanSlug}` : `${base}/...`;
}

export function sanitizeSlugInput(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
}

export function slugifyTitle(title: string): string {
  let base = sanitizeSlugInput(title || '');
  if (base.length < MIN_SLUG_LENGTH) {
    return generateRandomSlugCode(6);
  }
  if (RESERVED_SLUGS.has(base)) {
    const suffix = '-2';
    base = `${base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, '')}${suffix}`;
  }
  return base;
}

export function buildNumberedSlug(base: string, num: number): string {
  const sanitized = sanitizeSlugInput(base || '');
  const cleanBase = sanitized.length >= MIN_SLUG_LENGTH ? sanitized : slugifyTitle(base);
  const suffix = `-${num}`;
  const maxBaseLen = Math.max(1, MAX_SLUG_LENGTH - suffix.length);
  const trimmedBase = cleanBase.slice(0, maxBaseLen).replace(/-+$/g, '') || generateRandomSlugCode(6);
  return `${trimmedBase}${suffix}`;
}

export function validateCustomSlug(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Please enter a quiz link name.' };
  }
  if (trimmed.length < MIN_SLUG_LENGTH) {
    return {
      valid: false,
      normalized: trimmed,
      error: `Link must be at least ${MIN_SLUG_LENGTH} characters.`,
    };
  }
  if (trimmed.length > MAX_SLUG_LENGTH) {
    return {
      valid: false,
      normalized: trimmed.slice(0, MAX_SLUG_LENGTH),
      error: `Link must be ${MAX_SLUG_LENGTH} characters or fewer.`,
    };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Use only lowercase letters, numbers, and single hyphens between words.',
    };
  }
  if (RESERVED_SLUGS.has(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: `"${trimmed}" is a reserved word and cannot be used as a quiz link.`,
    };
  }
  return { valid: true, normalized: trimmed };
}
