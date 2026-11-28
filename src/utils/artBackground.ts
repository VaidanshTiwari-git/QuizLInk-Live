import type { ThemeMode } from '../context/ThemeContext';
import { buildCustomThemeTokens } from './customThemeColor';

export interface PainterlyPalette {
  id: string;
  name: string;
  mode: ThemeMode;
  isDark: boolean;
  isAnimated: boolean;
  base: string;
  wash: string;
  blobs: [string, string, string];
  brush: string;
  headerGradient: string;
  cardGradient: string;
  cardBorder: string;
  buttonGradient: string;
  buttonHoverGradient: string;
  buttonBorder: string;
  buttonText: string;
  footerGradient: string;
  bandHeroGradient: string;
  bandFeaturesGradient: string;
  subbarGradient: string;
  cardOpacity: number;
}

export const LIGHT_SOLID_PALETTE: PainterlyPalette = {
  id: 'light-solid',
  name: 'Clean White',
  mode: 'light',
  isDark: false,
  isAnimated: false,
  base: '#ffffff',
  wash: 'none',
  blobs: ['#ffffff', '#ffffff', '#ffffff'],
  brush: 'none',
  headerGradient: '#ffffff',
  cardGradient: '#ffffff',
  cardBorder: 'rgba(226, 232, 240, 0.95)',
  buttonGradient: '#2563eb',
  buttonHoverGradient: '#1d4ed8',
  buttonBorder: 'rgba(29, 78, 216, 0.2)',
  buttonText: '#ffffff',
  footerGradient: '#ffffff',
  bandHeroGradient: '#ffffff',
  bandFeaturesGradient: '#ffffff',
  subbarGradient: '#ffffff',
  cardOpacity: 1,
};

export const DARK_SOLID_PALETTE: PainterlyPalette = {
  id: 'dark-solid',
  name: 'Obsidian Black',
  mode: 'dark',
  isDark: true,
  isAnimated: false,
  base: '#0b0b0f',
  wash: 'none',
  blobs: ['#0b0b0f', '#0b0b0f', '#0b0b0f'],
  brush: 'none',
  headerGradient: '#111117',
  cardGradient: '#181820',
  cardBorder: 'rgba(63, 63, 78, 0.72)',
  buttonGradient: '#2563eb',
  buttonHoverGradient: '#1d4ed8',
  buttonBorder: 'rgba(96, 165, 250, 0.3)',
  buttonText: '#ffffff',
  footerGradient: '#111117',
  bandHeroGradient: '#0b0b0f',
  bandFeaturesGradient: '#111117',
  subbarGradient: '#111117',
  cardOpacity: 1,
};

interface PastelSeed {
  id: string;
  name: string;
  base: string;
  c1: string;
  c2: string;
  c3: string;
  rgba1: string;
  rgba2: string;
  rgba3: string;
  btnStart: string;
  btnEnd: string;
}

// 10 multi-colour pastel palettes for Gradient mode (with slow ~25s moving background & crisp dark text)
const GRADIENT_PASTEL_SEEDS: PastelSeed[] = [
  {
    id: 'gradient-01',
    name: 'Sky, Mint & Lavender',
    base: '#f9fcff',
    c1: '#e0f2fe',
    c2: '#d1fae5',
    c3: '#ede9fe',
    rgba1: '186, 230, 253',
    rgba2: '167, 243, 208',
    rgba3: '221, 214, 254',
    btnStart: '#bae6fd',
    btnEnd: '#a7f3d0',
  },
  {
    id: 'gradient-02',
    name: 'Peach, Rose & Buttercream',
    base: '#fffcf9',
    c1: '#ffedd5',
    c2: '#fce7f3',
    c3: '#fef9c3',
    rgba1: '254, 215, 170',
    rgba2: '251, 207, 232',
    rgba3: '254, 240, 138',
    btnStart: '#fed7aa',
    btnEnd: '#fbcfe8',
  },
  {
    id: 'gradient-03',
    name: 'Aqua, Periwinkle & Blush',
    base: '#f8fdff',
    c1: '#ccfbf1',
    c2: '#e0e7ff',
    c3: '#ffe4e6',
    rgba1: '153, 246, 228',
    rgba2: '199, 210, 254',
    rgba3: '254, 205, 211',
    btnStart: '#99f6e4',
    btnEnd: '#c7d2fe',
  },
  {
    id: 'gradient-04',
    name: 'Sage, Sky & Cream',
    base: '#fbfef9',
    c1: '#dcfce7',
    c2: '#e0f2fe',
    c3: '#fef3c7',
    rgba1: '187, 247, 208',
    rgba2: '186, 230, 253',
    rgba3: '253, 230, 138',
    btnStart: '#bbf7d0',
    btnEnd: '#bae6fd',
  },
  {
    id: 'gradient-05',
    name: 'Orchid, Peach & Mint',
    base: '#fefbff',
    c1: '#fae8ff',
    c2: '#ffedd5',
    c3: '#d1fae5',
    rgba1: '245, 208, 254',
    rgba2: '254, 215, 170',
    rgba3: '167, 243, 208',
    btnStart: '#f5d0fe',
    btnEnd: '#fed7aa',
  },
  {
    id: 'gradient-06',
    name: 'Lavender, Aqua & Vanilla',
    base: '#fcfbff',
    c1: '#ede9fe',
    c2: '#ccfbf1',
    c3: '#fef9c3',
    rgba1: '221, 214, 254',
    rgba2: '153, 246, 228',
    rgba3: '254, 240, 138',
    btnStart: '#ddd6fe',
    btnEnd: '#99f6e4',
  },
  {
    id: 'gradient-07',
    name: 'Blush, Periwinkle & Mint',
    base: '#fffbfc',
    c1: '#ffe4e6',
    c2: '#e0e7ff',
    c3: '#d1fae5',
    rgba1: '254, 205, 211',
    rgba2: '199, 210, 254',
    rgba3: '167, 243, 208',
    btnStart: '#fecdd3',
    btnEnd: '#c7d2fe',
  },
  {
    id: 'gradient-08',
    name: 'Buttercream, Sky & Rose',
    base: '#fffef8',
    c1: '#fef9c3',
    c2: '#e0f2fe',
    c3: '#fce7f3',
    rgba1: '254, 240, 138',
    rgba2: '186, 230, 253',
    rgba3: '251, 207, 232',
    btnStart: '#fde68a',
    btnEnd: '#bae6fd',
  },
  {
    id: 'gradient-09',
    name: 'Seafoam, Orchid & Sky',
    base: '#f8fefc',
    c1: '#d1fae5',
    c2: '#fae8ff',
    c3: '#e0f2fe',
    rgba1: '167, 243, 208',
    rgba2: '245, 208, 254',
    rgba3: '186, 230, 253',
    btnStart: '#a7f3d0',
    btnEnd: '#f5d0fe',
  },
  {
    id: 'gradient-10',
    name: 'Rose, Sage & Periwinkle',
    base: '#fffcfd',
    c1: '#fce7f3',
    c2: '#dcfce7',
    c3: '#e0e7ff',
    rgba1: '251, 207, 232',
    rgba2: '187, 247, 208',
    rgba3: '199, 210, 254',
    btnStart: '#fbcfe8',
    btnEnd: '#bbf7d0',
  },
];

function buildGradientPalette(seed: PastelSeed, index: number): PainterlyPalette {
  const angle = 112 + (index % 5) * 10;
  return {
    id: seed.id,
    name: seed.name,
    mode: 'gradient',
    isDark: false,
    isAnimated: true,
    base: seed.base,
    wash: `radial-gradient(115% 88% at 14% 12%, rgba(${seed.rgba1}, 0.56) 0%, transparent 56%), radial-gradient(98% 84% at 86% 18%, rgba(${seed.rgba2}, 0.5) 0%, transparent 55%), radial-gradient(108% 88% at 62% 88%, rgba(${seed.rgba3}, 0.48) 0%, transparent 58%)`,
    blobs: [seed.c1, seed.c2, seed.c3],
    brush: `repeating-linear-gradient(${index % 2 === 0 ? -18 : 18}deg, rgba(${seed.rgba1}, 0.04) 0px, rgba(${seed.rgba1}, 0.04) 28px, transparent 28px, transparent 78px)`,
    headerGradient: `linear-gradient(${angle}deg, rgba(255, 255, 255, 0.9) 0%, ${seed.c1} 52%, ${seed.c2} 100%)`,
    cardGradient: `linear-gradient(${angle + 22}deg, rgba(255, 255, 255, 0.93) 0%, ${seed.c2} 54%, ${seed.c3} 100%)`,
    cardBorder: 'rgba(148, 163, 184, 0.34)',
    buttonGradient: `linear-gradient(${angle}deg, ${seed.btnStart} 0%, ${seed.btnEnd} 100%)`,
    buttonHoverGradient: `linear-gradient(${angle}deg, ${seed.btnEnd} 0%, ${seed.btnStart} 100%)`,
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
    buttonText: '#0f172a',
    footerGradient: `linear-gradient(${angle}deg, ${seed.c3} 0%, ${seed.c1} 58%, rgba(255, 255, 255, 0.92) 100%)`,
    bandHeroGradient: `linear-gradient(${angle + 15}deg, rgba(255, 255, 255, 0.88) 0%, ${seed.c1} 52%, ${seed.c3} 100%)`,
    bandFeaturesGradient: `linear-gradient(${angle + 25}deg, ${seed.c2} 0%, rgba(255, 255, 255, 0.9) 52%, ${seed.c1} 100%)`,
    subbarGradient: `linear-gradient(${angle}deg, rgba(255, 255, 255, 0.9) 0%, ${seed.c1} 56%, ${seed.c2} 100%)`,
    cardOpacity: 0.92,
  };
}

export const GRADIENT_PALETTES: PainterlyPalette[] = GRADIENT_PASTEL_SEEDS.map((seed, index) =>
  buildGradientPalette(seed, index)
);

export const PAINTERLY_PALETTES: PainterlyPalette[] = [
  LIGHT_SOLID_PALETTE,
  DARK_SOLID_PALETTE,
  ...GRADIENT_PALETTES,
];

export function buildCustomPalette(customColor: string): PainterlyPalette {
  const tokens = buildCustomThemeTokens(customColor);
  return {
    id: `custom-${tokens.chosenHex.slice(1)}`,
    name: `Custom ${tokens.chosenHex.toUpperCase()}`,
    mode: 'custom',
    isDark: tokens.isDark,
    isAnimated: false,
    base: tokens.base,
    wash: tokens.wash,
    blobs: tokens.blobs,
    brush: 'none',
    headerGradient: tokens.headerGradient,
    cardGradient: tokens.cardGradient,
    cardBorder: tokens.cardBorder,
    buttonGradient: tokens.buttonBg,
    buttonHoverGradient: tokens.buttonHoverBg,
    buttonBorder: tokens.buttonBorder,
    buttonText: tokens.buttonText,
    footerGradient: tokens.footerGradient,
    bandHeroGradient: tokens.bandHeroGradient,
    bandFeaturesGradient: tokens.bandFeaturesGradient,
    subbarGradient: tokens.subbarGradient,
    cardOpacity: tokens.isDark ? 0.9 : 0.94,
  };
}

const LAST_GRADIENT_PALETTE_KEY = 'quizlink_last_palette_id_gradient';

let activeGradientStepKey: string | null = null;
let activeGradientPalette: PainterlyPalette | null = null;

export function resetGradientSequence(): void {
  activeGradientStepKey = null;
  activeGradientPalette = null;
}

/**
 * Resolves the active palette for the requested theme mode and custom color.
 * - `light`: plain white background & white cards, dark text, one solid accent button.
 * - `dark`: plain black (#0b0b0f) background, dark grey cards, light text, one solid accent button.
 * - `custom`: single-hue light-tint-to-deep-shade gradient derived from `customColor` with automatic dark/light text.
 * - `gradient`: picks 1 random palette from 10 multi-colour pastel palettes per page load/navigation, never repeating consecutively, steady on the current page.
 */
export function selectGradientForStep(
  stepKey: string,
  mode: ThemeMode = 'light',
  customColor = '#3b82f6'
): PainterlyPalette {
  if (mode === 'light') {
    return LIGHT_SOLID_PALETTE;
  }
  if (mode === 'dark') {
    return DARK_SOLID_PALETTE;
  }
  if (mode === 'custom') {
    return buildCustomPalette(customColor);
  }

  const cleanKey = stepKey || 'default';
  if (cleanKey === activeGradientStepKey && activeGradientPalette) {
    return activeGradientPalette;
  }

  let lastStoredId: string | null = null;
  try {
    lastStoredId = localStorage.getItem(LAST_GRADIENT_PALETTE_KEY);
  } catch {
    // Ignore storage read errors
  }

  const excludedIds = new Set<string>();
  if (lastStoredId) excludedIds.add(lastStoredId);
  if (activeGradientPalette?.id) excludedIds.add(activeGradientPalette.id);

  const candidates = GRADIENT_PALETTES.filter((p) => !excludedIds.has(p.id));
  const selectionPool = candidates.length > 0 ? candidates : GRADIENT_PALETTES;
  const picked = selectionPool[Math.floor(Math.random() * selectionPool.length)] || GRADIENT_PALETTES[0];

  activeGradientStepKey = cleanKey;
  activeGradientPalette = picked;

  try {
    localStorage.setItem(LAST_GRADIENT_PALETTE_KEY, picked.id);
  } catch {
    // Ignore storage write errors
  }

  return picked;
}

export function getVisitQuizArtworkUrl(quizId: string, urls: string[]): string {
  const clean = urls.map((u) => u.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];

  const sessionKey = `quizlink_quiz_artwork_${quizId}`;
  const lastKey = `quizlink_quiz_artwork_last_${quizId}`;
  try {
    const saved = sessionStorage.getItem(sessionKey);
    if (saved && clean.includes(saved)) {
      return saved;
    }
    const last = localStorage.getItem(lastKey);
    const pool = last && clean.length > 1 ? clean.filter((u) => u !== last) : clean;
    const picked = pool[Math.floor(Math.random() * pool.length)] || clean[0];
    sessionStorage.setItem(sessionKey, picked);
    localStorage.setItem(lastKey, picked);
    return picked;
  } catch {
    return clean[0];
  }
}
