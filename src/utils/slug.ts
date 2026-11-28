export const MAX_SLUG_LENGTH = 60;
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
]);

export function sanitizeSlugInput(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
}

export function slugifyTitle(title: string): string {
  let base = sanitizeSlugInput(title || '');
  if (base.length < MIN_SLUG_LENGTH) {
    base = 'untitled-quiz';
  }
  if (RESERVED_SLUGS.has(base)) {
    const suffix = '-quiz';
    base = `${base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, '')}${suffix}`;
  }
  return base;
}

export function buildNumberedSlug(base: string, num: number): string {
  const cleanBase = slugifyTitle(base);
  const suffix = `-${num}`;
  const maxBaseLen = Math.max(1, MAX_SLUG_LENGTH - suffix.length);
  const trimmedBase = cleanBase.slice(0, maxBaseLen).replace(/-+$/g, '') || 'untitled';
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
