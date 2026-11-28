import type { ThemeMode } from '../context/ThemeContext';

export interface PainterlyPalette {
  id: string;
  name: string;
  mode: ThemeMode;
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
  footerGradient: string;
  bandHeroGradient: string;
  bandFeaturesGradient: string;
  subbarGradient: string;
  cardOpacity: number;
}

interface LightPaletteSeed {
  id: string;
  name: string;
  base: string;
  primary: string;
  secondary: string;
  tintCardA: string;
  tintCardB: string;
  washRgbaA: string;
  washRgbaB: string;
  buttonSolid: string;
  buttonHoverSolid: string;
  buttonBorder: string;
}

interface DarkPaletteSeed {
  id: string;
  name: string;
  base: string;
  blobA: string;
  blobB: string;
  blobC: string;
  washRgbaA: string;
  washRgbaB: string;
  glassA: string;
  glassB: string;
  buttonSolid: string;
  buttonHoverSolid: string;
  buttonBorder: string;
}

// 10 cohesive pastel Light palettes — each strictly one color family, solid pastel button with dark text
const LIGHT_SEEDS: LightPaletteSeed[] = [
  {
    id: 'light-01',
    name: 'Sky to Mint',
    base: '#F7FCFF',
    primary: '#E0F2FE',
    secondary: '#D1FAE5',
    tintCardA: '#F0F9FF',
    tintCardB: '#ECFDF5',
    washRgbaA: '186, 230, 253',
    washRgbaB: '167, 243, 208',
    buttonSolid: '#A7F3D0',
    buttonHoverSolid: '#7DE8BE',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-02',
    name: 'Peach to Cream',
    base: '#FFFDF8',
    primary: '#FFEDD5',
    secondary: '#FEF3C7',
    tintCardA: '#FFF7ED',
    tintCardB: '#FEFCE8',
    washRgbaA: '254, 215, 170',
    washRgbaB: '253, 230, 138',
    buttonSolid: '#FED7AA',
    buttonHoverSolid: '#FDBA74',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-03',
    name: 'Lavender to Blush',
    base: '#FDFBFF',
    primary: '#EDE9FE',
    secondary: '#FCE7F3',
    tintCardA: '#F5F3FF',
    tintCardB: '#FDF2F8',
    washRgbaA: '221, 214, 254',
    washRgbaB: '251, 207, 232',
    buttonSolid: '#DDD6FE',
    buttonHoverSolid: '#C4B5FD',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-04',
    name: 'Sage to Ivory',
    base: '#FAFDF9',
    primary: '#DCFCE7',
    secondary: '#FEFCE8',
    tintCardA: '#F0FDF4',
    tintCardB: '#FEFCE8',
    washRgbaA: '187, 247, 208',
    washRgbaB: '236, 252, 203',
    buttonSolid: '#BBF7D0',
    buttonHoverSolid: '#86EFAC',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-05',
    name: 'Rose to Pearl',
    base: '#FFFCFD',
    primary: '#FFE4E6',
    secondary: '#FCE7F3',
    tintCardA: '#FFF1F2',
    tintCardB: '#FDF2F8',
    washRgbaA: '254, 205, 211',
    washRgbaB: '251, 207, 232',
    buttonSolid: '#FECDD3',
    buttonHoverSolid: '#FDA4AF',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-06',
    name: 'Buttercream to Honey',
    base: '#FFFDF6',
    primary: '#FEF9C3',
    secondary: '#FFEDD5',
    tintCardA: '#FEFCE8',
    tintCardB: '#FFF7ED',
    washRgbaA: '254, 240, 138',
    washRgbaB: '254, 215, 170',
    buttonSolid: '#FDE68A',
    buttonHoverSolid: '#FCD34D',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-07',
    name: 'Aqua to Ice Blue',
    base: '#F7FEFD',
    primary: '#CCFBF1',
    secondary: '#E0F2FE',
    tintCardA: '#F0FDFA',
    tintCardB: '#E0F2FE',
    washRgbaA: '153, 246, 228',
    washRgbaB: '186, 230, 253',
    buttonSolid: '#99F6E4',
    buttonHoverSolid: '#5EEAD4',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-08',
    name: 'Periwinkle to Cloud',
    base: '#F9FBFF',
    primary: '#E0E7FF',
    secondary: '#DBEAFE',
    tintCardA: '#EEF2FF',
    tintCardB: '#EFF6FF',
    washRgbaA: '199, 210, 254',
    washRgbaB: '191, 219, 254',
    buttonSolid: '#C7D2FE',
    buttonHoverSolid: '#A5B4FC',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-09',
    name: 'Orchid to Lilac Mist',
    base: '#FEFBFF',
    primary: '#FAE8FF',
    secondary: '#F3E8FF',
    tintCardA: '#FDF4FF',
    tintCardB: '#F5F3FF',
    washRgbaA: '245, 208, 254',
    washRgbaB: '233, 213, 255',
    buttonSolid: '#F5D0FE',
    buttonHoverSolid: '#E9B3FB',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
  {
    id: 'light-10',
    name: 'Apricot to Vanilla',
    base: '#FFFCF7',
    primary: '#FFE8D6',
    secondary: '#FFF3C4',
    tintCardA: '#FFF3E6',
    tintCardB: '#FFFBEB',
    washRgbaA: '253, 213, 177',
    washRgbaB: '254, 243, 199',
    buttonSolid: '#FDD5B1',
    buttonHoverSolid: '#FBBF8A',
    buttonBorder: 'rgba(15, 23, 42, 0.14)',
  },
];

// 10 cohesive Dark palettes — deep rich pairs with dark glass cards and high-contrast light text
const DARK_SEEDS: DarkPaletteSeed[] = [
  {
    id: 'dark-01',
    name: 'Navy to Plum',
    base: '#0B132B',
    blobA: '#1E3A8A',
    blobB: '#581C87',
    blobC: '#312E81',
    washRgbaA: '30, 58, 138',
    washRgbaB: '88, 28, 135',
    glassA: 'rgba(17, 25, 60, 0.84)',
    glassB: 'rgba(38, 22, 66, 0.84)',
    buttonSolid: '#4338CA',
    buttonHoverSolid: '#4F46E5',
    buttonBorder: 'rgba(165, 180, 252, 0.28)',
  },
  {
    id: 'dark-02',
    name: 'Deep Teal to Indigo',
    base: '#071A24',
    blobA: '#0F766E',
    blobB: '#312E81',
    blobC: '#155E75',
    washRgbaA: '15, 118, 110',
    washRgbaB: '49, 46, 129',
    glassA: 'rgba(11, 40, 52, 0.84)',
    glassB: 'rgba(24, 26, 66, 0.84)',
    buttonSolid: '#0F766E',
    buttonHoverSolid: '#115E59',
    buttonBorder: 'rgba(153, 246, 228, 0.26)',
  },
  {
    id: 'dark-03',
    name: 'Charcoal to Burgundy',
    base: '#191319',
    blobA: '#3B2D3E',
    blobB: '#7F1D3A',
    blobC: '#4A1D36',
    washRgbaA: '74, 29, 54',
    washRgbaB: '127, 29, 58',
    glassA: 'rgba(34, 24, 34, 0.86)',
    glassB: 'rgba(58, 22, 38, 0.84)',
    buttonSolid: '#881337',
    buttonHoverSolid: '#9F1239',
    buttonBorder: 'rgba(253, 164, 175, 0.28)',
  },
  {
    id: 'dark-04',
    name: 'Midnight Sapphire to Cobalt',
    base: '#09152E',
    blobA: '#1E3A8A',
    blobB: '#1D4ED8',
    blobC: '#172554',
    washRgbaA: '30, 58, 138',
    washRgbaB: '29, 78, 216',
    glassA: 'rgba(15, 29, 64, 0.85)',
    glassB: 'rgba(21, 43, 88, 0.84)',
    buttonSolid: '#1D4ED8',
    buttonHoverSolid: '#2563EB',
    buttonBorder: 'rgba(147, 197, 253, 0.28)',
  },
  {
    id: 'dark-05',
    name: 'Abyssal Teal to Emerald',
    base: '#071D1F',
    blobA: '#115E59',
    blobB: '#065F46',
    blobC: '#134E4A',
    washRgbaA: '17, 94, 89',
    washRgbaB: '6, 95, 70',
    glassA: 'rgba(11, 42, 46, 0.85)',
    glassB: 'rgba(10, 52, 44, 0.84)',
    buttonSolid: '#047857',
    buttonHoverSolid: '#065F46',
    buttonBorder: 'rgba(110, 231, 183, 0.26)',
  },
  {
    id: 'dark-06',
    name: 'Dusk Plum to Mulberry',
    base: '#150F29',
    blobA: '#4C1D95',
    blobB: '#701A75',
    blobC: '#581C87',
    washRgbaA: '76, 29, 149',
    washRgbaB: '112, 26, 117',
    glassA: 'rgba(32, 20, 62, 0.85)',
    glassB: 'rgba(54, 19, 64, 0.84)',
    buttonSolid: '#6D28D9',
    buttonHoverSolid: '#7C3AED',
    buttonBorder: 'rgba(216, 180, 254, 0.28)',
  },
  {
    id: 'dark-07',
    name: 'Slate Indigo to Violet',
    base: '#0F142C',
    blobA: '#3730A3',
    blobB: '#5B21B6',
    blobC: '#312E81',
    washRgbaA: '55, 48, 163',
    washRgbaB: '91, 33, 182',
    glassA: 'rgba(22, 26, 62, 0.85)',
    glassB: 'rgba(40, 24, 72, 0.84)',
    buttonSolid: '#4F46E5',
    buttonHoverSolid: '#4338CA',
    buttonBorder: 'rgba(196, 181, 253, 0.28)',
  },
  {
    id: 'dark-08',
    name: 'Deep Ocean to Cyan Dusk',
    base: '#081B28',
    blobA: '#155E75',
    blobB: '#1E40AF',
    blobC: '#164E63',
    washRgbaA: '21, 94, 117',
    washRgbaB: '30, 64, 175',
    glassA: 'rgba(12, 39, 58, 0.85)',
    glassB: 'rgba(19, 44, 78, 0.84)',
    buttonSolid: '#0E7490',
    buttonHoverSolid: '#155E75',
    buttonBorder: 'rgba(165, 243, 252, 0.26)',
  },
  {
    id: 'dark-09',
    name: 'Obsidian Wine to Rose Plum',
    base: '#1A101E',
    blobA: '#6B2158',
    blobB: '#4C1D95',
    blobC: '#831843',
    washRgbaA: '107, 33, 88',
    washRgbaB: '76, 29, 149',
    glassA: 'rgba(42, 19, 46, 0.85)',
    glassB: 'rgba(36, 20, 60, 0.84)',
    buttonSolid: '#7E22CE',
    buttonHoverSolid: '#6B21A8',
    buttonBorder: 'rgba(240, 171, 252, 0.28)',
  },
  {
    id: 'dark-10',
    name: 'Forest Slate to Deep Teal',
    base: '#091B1E',
    blobA: '#134E4A',
    blobB: '#1E3A5F',
    blobC: '#115E59',
    washRgbaA: '19, 78, 74',
    washRgbaB: '30, 58, 95',
    glassA: 'rgba(14, 42, 44, 0.85)',
    glassB: 'rgba(19, 38, 60, 0.84)',
    buttonSolid: '#0F766E',
    buttonHoverSolid: '#134E4A',
    buttonBorder: 'rgba(153, 246, 228, 0.26)',
  },
];

function buildLightPalette(seed: LightPaletteSeed, index: number): PainterlyPalette {
  const angle = 115 + (index % 4) * 12;
  return {
    id: seed.id,
    name: seed.name,
    mode: 'light',
    base: seed.base,
    wash: `radial-gradient(115% 88% at 14% 12%, rgba(${seed.washRgbaA}, 0.52) 0%, transparent 56%), radial-gradient(98% 84% at 86% 18%, rgba(${seed.washRgbaB}, 0.48) 0%, transparent 55%), radial-gradient(108% 88% at 62% 88%, rgba(${seed.washRgbaA}, 0.42) 0%, transparent 58%)`,
    blobs: [seed.primary, seed.secondary, seed.primary],
    brush: `repeating-linear-gradient(${index % 2 === 0 ? -18 : 18}deg, rgba(${seed.washRgbaA}, 0.04) 0px, rgba(${seed.washRgbaA}, 0.04) 28px, transparent 28px, transparent 78px)`,
    headerGradient: `linear-gradient(${angle}deg, rgba(255, 255, 255, 0.92) 0%, ${seed.primary} 54%, ${seed.secondary} 100%)`,
    cardGradient: `linear-gradient(${angle + 20}deg, rgba(255, 255, 255, 0.95) 0%, ${seed.tintCardA} 56%, ${seed.tintCardB} 100%)`,
    cardBorder: 'rgba(148, 163, 184, 0.34)',
    buttonGradient: seed.buttonSolid,
    buttonHoverGradient: seed.buttonHoverSolid,
    buttonBorder: seed.buttonBorder,
    footerGradient: `linear-gradient(${angle}deg, ${seed.primary} 0%, ${seed.secondary} 58%, rgba(255, 255, 255, 0.92) 100%)`,
    bandHeroGradient: `linear-gradient(${angle + 15}deg, rgba(255, 255, 255, 0.9) 0%, ${seed.primary} 54%, ${seed.secondary} 100%)`,
    bandFeaturesGradient: `linear-gradient(${angle + 25}deg, ${seed.secondary} 0%, rgba(255, 255, 255, 0.9) 52%, ${seed.primary} 100%)`,
    subbarGradient: `linear-gradient(${angle}deg, rgba(255, 255, 255, 0.92) 0%, ${seed.primary} 58%, ${seed.secondary} 100%)`,
    cardOpacity: 0.92,
  };
}

function buildDarkPalette(seed: DarkPaletteSeed, index: number): PainterlyPalette {
  const angle = 115 + (index % 4) * 12;
  return {
    id: seed.id,
    name: seed.name,
    mode: 'dark',
    base: seed.base,
    wash: `radial-gradient(118% 90% at 14% 12%, rgba(${seed.washRgbaA}, 0.44) 0%, transparent 56%), radial-gradient(96% 85% at 86% 18%, rgba(${seed.washRgbaB}, 0.4) 0%, transparent 55%), radial-gradient(108% 92% at 62% 88%, rgba(${seed.washRgbaA}, 0.38) 0%, transparent 58%)`,
    blobs: [seed.blobA, seed.blobB, seed.blobC],
    brush: `repeating-linear-gradient(${index % 2 === 0 ? -18 : 18}deg, rgba(${seed.washRgbaB}, 0.05) 0px, rgba(${seed.washRgbaB}, 0.05) 28px, transparent 28px, transparent 78px)`,
    headerGradient: `linear-gradient(${angle}deg, ${seed.glassA} 0%, ${seed.glassB} 100%)`,
    cardGradient: `linear-gradient(${angle + 20}deg, ${seed.glassA} 0%, ${seed.glassB} 100%)`,
    cardBorder: 'rgba(148, 163, 184, 0.26)',
    buttonGradient: seed.buttonSolid,
    buttonHoverGradient: seed.buttonHoverSolid,
    buttonBorder: seed.buttonBorder,
    footerGradient: `linear-gradient(${angle}deg, ${seed.glassB} 0%, ${seed.glassA} 100%)`,
    bandHeroGradient: `linear-gradient(${angle + 15}deg, ${seed.glassA} 0%, ${seed.glassB} 100%)`,
    bandFeaturesGradient: `linear-gradient(${angle + 25}deg, ${seed.glassB} 0%, ${seed.glassA} 100%)`,
    subbarGradient: `linear-gradient(${angle}deg, ${seed.glassA} 0%, ${seed.glassB} 100%)`,
    cardOpacity: 0.85,
  };
}

// 10 Light pastel palettes + 10 Dark rich palettes
export const LIGHT_PALETTES: PainterlyPalette[] = LIGHT_SEEDS.map((seed, index) =>
  buildLightPalette(seed, index)
);

export const DARK_PALETTES: PainterlyPalette[] = DARK_SEEDS.map((seed, index) =>
  buildDarkPalette(seed, index)
);

export const PAINTERLY_PALETTES: PainterlyPalette[] = [...LIGHT_PALETTES, ...DARK_PALETTES];

const LAST_PALETTE_KEY_PREFIX = 'quizlink_last_palette_id_';

const activeStepKeyByMode: Partial<Record<ThemeMode, string>> = {};
const activePaletteByMode: Partial<Record<ThemeMode, PainterlyPalette>> = {};

export function resetGradientSequence(): void {
  delete activeStepKeyByMode.light;
  delete activeStepKeyByMode.dark;
  delete activePaletteByMode.light;
  delete activePaletteByMode.dark;
}

function getPalettesForMode(mode: ThemeMode): PainterlyPalette[] {
  return mode === 'dark' ? DARK_PALETTES : LIGHT_PALETTES;
}

/**
 * Picks one cohesive palette at random from the active mode's 10-palette list.
 * - Uses that same palette across header, background, cards, and buttons on the page.
 * - Stays locked while `stepKey` stays the same on a screen so it never flickers.
 * - Never repeats the immediately previous palette on consecutive loads or navigations.
 */
export function selectGradientForStep(stepKey: string, mode: ThemeMode = 'light'): PainterlyPalette {
  const cleanKey = stepKey || 'default';
  const pool = getPalettesForMode(mode);

  const currentForMode = activePaletteByMode[mode];
  if (cleanKey === activeStepKeyByMode[mode] && currentForMode) {
    return currentForMode;
  }

  let lastStoredId: string | null = null;
  try {
    lastStoredId = localStorage.getItem(`${LAST_PALETTE_KEY_PREFIX}${mode}`);
  } catch {
    // Ignore storage read errors
  }

  const excludedIds = new Set<string>();
  if (lastStoredId) excludedIds.add(lastStoredId);
  if (currentForMode?.id) excludedIds.add(currentForMode.id);

  const candidates = pool.filter((p) => !excludedIds.has(p.id));
  const selectionPool = candidates.length > 0 ? candidates : pool;
  const picked = selectionPool[Math.floor(Math.random() * selectionPool.length)] || pool[0];

  activeStepKeyByMode[mode] = cleanKey;
  activePaletteByMode[mode] = picked;

  try {
    localStorage.setItem(`${LAST_PALETTE_KEY_PREFIX}${mode}`, picked.id);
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
