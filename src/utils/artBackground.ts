export interface PainterlyThemeVariant {
  base: string;
  wash: string;
  blobs: [string, string, string];
  brush: string;
  cardOpacity: number;
}

export interface PainterlyPalette {
  id: string;
  name: string;
  light: PainterlyThemeVariant;
  dark: PainterlyThemeVariant;
}

export const PAINTERLY_PALETTES: PainterlyPalette[] = [
  {
    id: 'morning-meadow',
    name: 'Morning Meadow',
    light: {
      base: '#FDFBF5',
      wash: 'radial-gradient(120% 90% at 12% 10%, rgba(186, 230, 253, 0.56) 0%, transparent 55%), radial-gradient(95% 85% at 88% 18%, rgba(209, 250, 229, 0.54) 0%, transparent 54%), radial-gradient(110% 95% at 75% 88%, rgba(252, 231, 243, 0.52) 0%, transparent 56%)',
      blobs: ['#BAE6FD', '#A7F3D0', '#FDE68A'],
      brush: 'repeating-linear-gradient(-22deg, rgba(186, 230, 253, 0.08) 0px, rgba(186, 230, 253, 0.08) 28px, transparent 28px, transparent 74px)',
      cardOpacity: 0.88,
    },
    dark: {
      base: '#0B1220',
      wash: 'radial-gradient(120% 90% at 15% 12%, rgba(14, 116, 144, 0.3) 0%, transparent 56%), radial-gradient(95% 85% at 85% 20%, rgba(16, 185, 129, 0.2) 0%, transparent 54%), radial-gradient(110% 95% at 74% 88%, rgba(91, 33, 182, 0.24) 0%, transparent 58%)',
      blobs: ['#0C4A6E', '#065F46', '#4C1D95'],
      brush: 'repeating-linear-gradient(-22deg, rgba(56, 189, 248, 0.04) 0px, rgba(56, 189, 248, 0.04) 28px, transparent 28px, transparent 74px)',
      cardOpacity: 0.84,
    },
  },
  {
    id: 'rosewater-mist',
    name: 'Rosewater Mist',
    light: {
      base: '#FFFDF9',
      wash: 'radial-gradient(110% 90% at 18% 15%, rgba(251, 207, 232, 0.54) 0%, transparent 55%), radial-gradient(100% 90% at 84% 12%, rgba(254, 243, 199, 0.58) 0%, transparent 56%), radial-gradient(100% 95% at 80% 85%, rgba(221, 214, 254, 0.5) 0%, transparent 55%)',
      blobs: ['#FBCFE8', '#FEF3C7', '#DDD6FE'],
      brush: 'repeating-linear-gradient(24deg, rgba(251, 207, 232, 0.08) 0px, rgba(251, 207, 232, 0.08) 32px, transparent 32px, transparent 84px)',
      cardOpacity: 0.9,
    },
    dark: {
      base: '#140E21',
      wash: 'radial-gradient(110% 90% at 18% 15%, rgba(157, 23, 77, 0.28) 0%, transparent 56%), radial-gradient(100% 90% at 84% 12%, rgba(120, 53, 15, 0.22) 0%, transparent 56%), radial-gradient(100% 95% at 80% 85%, rgba(109, 40, 217, 0.24) 0%, transparent 55%)',
      blobs: ['#831843', '#713F12', '#5B21B6'],
      brush: 'repeating-linear-gradient(24deg, rgba(244, 114, 182, 0.04) 0px, rgba(244, 114, 182, 0.04) 32px, transparent 32px, transparent 84px)',
      cardOpacity: 0.85,
    },
  },
  {
    id: 'sky-atelier',
    name: 'Sky Atelier',
    light: {
      base: '#F9FBFE',
      wash: 'radial-gradient(115% 90% at 80% 10%, rgba(186, 230, 253, 0.6) 0%, transparent 55%), radial-gradient(95% 85% at 14% 20%, rgba(254, 249, 195, 0.55) 0%, transparent 54%), radial-gradient(105% 90% at 24% 86%, rgba(167, 243, 208, 0.48) 0%, transparent 55%)',
      blobs: ['#BAE6FD', '#FEF9C3', '#A7F3D0'],
      brush: 'repeating-linear-gradient(-18deg, rgba(125, 211, 252, 0.08) 0px, rgba(125, 211, 252, 0.08) 26px, transparent 26px, transparent 70px)',
      cardOpacity: 0.88,
    },
    dark: {
      base: '#0A1423',
      wash: 'radial-gradient(115% 90% at 80% 10%, rgba(2, 132, 199, 0.28) 0%, transparent 56%), radial-gradient(95% 85% at 14% 20%, rgba(161, 98, 7, 0.2) 0%, transparent 55%), radial-gradient(105% 90% at 24% 86%, rgba(13, 148, 136, 0.22) 0%, transparent 56%)',
      blobs: ['#0369A1', '#713F12', '#0F766E'],
      brush: 'repeating-linear-gradient(-18deg, rgba(56, 189, 248, 0.04) 0px, rgba(56, 189, 248, 0.04) 26px, transparent 26px, transparent 70px)',
      cardOpacity: 0.84,
    },
  },
  {
    id: 'lavender-linen',
    name: 'Lavender Linen',
    light: {
      base: '#FCF9FE',
      wash: 'radial-gradient(115% 95% at 20% 16%, rgba(221, 214, 254, 0.58) 0%, transparent 55%), radial-gradient(100% 90% at 85% 22%, rgba(252, 231, 243, 0.52) 0%, transparent 54%), radial-gradient(100% 95% at 72% 88%, rgba(254, 215, 170, 0.48) 0%, transparent 56%)',
      blobs: ['#DDD6FE', '#FCE7F3', '#FED7AA'],
      brush: 'repeating-linear-gradient(19deg, rgba(196, 181, 253, 0.08) 0px, rgba(196, 181, 253, 0.08) 30px, transparent 30px, transparent 80px)',
      cardOpacity: 0.88,
    },
    dark: {
      base: '#120F21',
      wash: 'radial-gradient(115% 95% at 20% 16%, rgba(109, 40, 217, 0.28) 0%, transparent 56%), radial-gradient(100% 90% at 85% 22%, rgba(190, 24, 93, 0.22) 0%, transparent 55%), radial-gradient(100% 95% at 72% 88%, rgba(13, 148, 136, 0.22) 0%, transparent 56%)',
      blobs: ['#5B21B6', '#9D174D', '#0F766E'],
      brush: 'repeating-linear-gradient(19deg, rgba(167, 139, 250, 0.04) 0px, rgba(167, 139, 250, 0.04) 30px, transparent 30px, transparent 80px)',
      cardOpacity: 0.85,
    },
  },
  {
    id: 'peach-sorbet',
    name: 'Peach Sorbet',
    light: {
      base: '#FFFBF7',
      wash: 'radial-gradient(115% 90% at 15% 15%, rgba(254, 215, 170, 0.58) 0%, transparent 55%), radial-gradient(100% 88% at 86% 18%, rgba(251, 207, 232, 0.5) 0%, transparent 54%), radial-gradient(105% 90% at 50% 90%, rgba(254, 243, 199, 0.58) 0%, transparent 56%)',
      blobs: ['#FED7AA', '#FBCFE8', '#FEF3C7'],
      brush: 'repeating-linear-gradient(-26deg, rgba(253, 186, 116, 0.08) 0px, rgba(253, 186, 116, 0.08) 28px, transparent 28px, transparent 78px)',
      cardOpacity: 0.9,
    },
    dark: {
      base: '#18111B',
      wash: 'radial-gradient(115% 90% at 15% 15%, rgba(154, 52, 18, 0.26) 0%, transparent 55%), radial-gradient(100% 88% at 86% 18%, rgba(157, 23, 77, 0.22) 0%, transparent 55%), radial-gradient(105% 90% at 50% 90%, rgba(76, 29, 149, 0.24) 0%, transparent 56%)',
      blobs: ['#7C2D12', '#831843', '#4C1D95'],
      brush: 'repeating-linear-gradient(-26deg, rgba(251, 146, 60, 0.035) 0px, rgba(251, 146, 60, 0.035) 28px, transparent 28px, transparent 78px)',
      cardOpacity: 0.85,
    },
  },
  {
    id: 'pale-gold-dawn',
    name: 'Pale Gold Dawn',
    light: {
      base: '#FEFDF6',
      wash: 'radial-gradient(120% 90% at 48% 10%, rgba(254, 240, 138, 0.5) 0%, transparent 56%), radial-gradient(95% 85% at 12% 55%, rgba(254, 215, 170, 0.48) 0%, transparent 54%), radial-gradient(105% 90% at 88% 82%, rgba(186, 230, 253, 0.5) 0%, transparent 55%)',
      blobs: ['#FEF08A', '#FED7AA', '#BAE6FD'],
      brush: 'repeating-linear-gradient(14deg, rgba(253, 224, 71, 0.07) 0px, rgba(253, 224, 71, 0.07) 30px, transparent 30px, transparent 82px)',
      cardOpacity: 0.9,
    },
    dark: {
      base: '#12151E',
      wash: 'radial-gradient(120% 90% at 48% 10%, rgba(146, 64, 14, 0.24) 0%, transparent 56%), radial-gradient(95% 85% at 12% 55%, rgba(154, 52, 18, 0.2) 0%, transparent 55%), radial-gradient(105% 90% at 88% 82%, rgba(3, 105, 161, 0.25) 0%, transparent 56%)',
      blobs: ['#78350F', '#7C2D12', '#075985'],
      brush: 'repeating-linear-gradient(14deg, rgba(251, 191, 36, 0.03) 0px, rgba(251, 191, 36, 0.03) 30px, transparent 30px, transparent 82px)',
      cardOpacity: 0.85,
    },
  },
  {
    id: 'mint-breeze',
    name: 'Mint Breeze',
    light: {
      base: '#F7FCFA',
      wash: 'radial-gradient(110% 90% at 14% 14%, rgba(167, 243, 208, 0.54) 0%, transparent 54%), radial-gradient(100% 88% at 86% 18%, rgba(186, 230, 253, 0.54) 0%, transparent 55%), radial-gradient(105% 90% at 75% 88%, rgba(254, 243, 199, 0.54) 0%, transparent 55%)',
      blobs: ['#A7F3D0', '#BAE6FD', '#FEF3C7'],
      brush: 'repeating-linear-gradient(-30deg, rgba(167, 243, 208, 0.08) 0px, rgba(167, 243, 208, 0.08) 28px, transparent 28px, transparent 76px)',
      cardOpacity: 0.88,
    },
    dark: {
      base: '#0A1718',
      wash: 'radial-gradient(110% 90% at 14% 14%, rgba(5, 150, 105, 0.25) 0%, transparent 55%), radial-gradient(100% 88% at 86% 18%, rgba(14, 116, 144, 0.25) 0%, transparent 55%), radial-gradient(105% 90% at 75% 88%, rgba(30, 58, 138, 0.26) 0%, transparent 56%)',
      blobs: ['#047857', '#0E7490', '#1E3A8A'],
      brush: 'repeating-linear-gradient(-30deg, rgba(52, 211, 153, 0.04) 0px, rgba(52, 211, 153, 0.04) 28px, transparent 28px, transparent 76px)',
      cardOpacity: 0.84,
    },
  },
  {
    id: 'sunset-watercolor',
    name: 'Sunset Watercolor',
    light: {
      base: '#FFF9FA',
      wash: 'radial-gradient(115% 90% at 20% 14%, rgba(254, 215, 170, 0.56) 0%, transparent 55%), radial-gradient(100% 88% at 85% 24%, rgba(233, 213, 255, 0.52) 0%, transparent 55%), radial-gradient(105% 90% at 35% 88%, rgba(251, 207, 232, 0.52) 0%, transparent 56%)',
      blobs: ['#FED7AA', '#E9D5FF', '#FBCFE8'],
      brush: 'repeating-linear-gradient(18deg, rgba(251, 207, 232, 0.08) 0px, rgba(251, 207, 232, 0.08) 32px, transparent 32px, transparent 84px)',
      cardOpacity: 0.89,
    },
    dark: {
      base: '#160E1B',
      wash: 'radial-gradient(115% 90% at 20% 14%, rgba(154, 52, 18, 0.24) 0%, transparent 55%), radial-gradient(100% 88% at 85% 24%, rgba(107, 33, 168, 0.26) 0%, transparent 55%), radial-gradient(105% 90% at 35% 88%, rgba(157, 23, 77, 0.24) 0%, transparent 56%)',
      blobs: ['#7C2D12', '#6B21A8', '#831843'],
      brush: 'repeating-linear-gradient(18deg, rgba(192, 132, 252, 0.035) 0px, rgba(192, 132, 252, 0.035) 32px, transparent 32px, transparent 84px)',
      cardOpacity: 0.85,
    },
  },
  {
    id: 'alpine-frost',
    name: 'Alpine Frost',
    light: {
      base: '#F7FAFE',
      wash: 'radial-gradient(115% 90% at 15% 12%, rgba(186, 230, 253, 0.58) 0%, transparent 55%), radial-gradient(95% 85% at 88% 20%, rgba(221, 214, 254, 0.52) 0%, transparent 55%), radial-gradient(105% 90% at 65% 88%, rgba(209, 250, 229, 0.48) 0%, transparent 55%)',
      blobs: ['#BAE6FD', '#DDD6FE', '#D1FAE5'],
      brush: 'repeating-linear-gradient(-15deg, rgba(147, 197, 253, 0.08) 0px, rgba(147, 197, 253, 0.08) 30px, transparent 30px, transparent 80px)',
      cardOpacity: 0.88,
    },
    dark: {
      base: '#0C1222',
      wash: 'radial-gradient(115% 90% at 15% 12%, rgba(29, 78, 216, 0.24) 0%, transparent 55%), radial-gradient(95% 85% at 88% 20%, rgba(91, 33, 182, 0.24) 0%, transparent 55%), radial-gradient(105% 90% at 65% 88%, rgba(13, 148, 136, 0.22) 0%, transparent 56%)',
      blobs: ['#1E3A8A', '#4C1D95', '#0F766E'],
      brush: 'repeating-linear-gradient(-15deg, rgba(96, 165, 250, 0.04) 0px, rgba(96, 165, 250, 0.04) 30px, transparent 30px, transparent 80px)',
      cardOpacity: 0.84,
    },
  },
  {
    id: 'blossom-garden',
    name: 'Blossom Garden',
    light: {
      base: '#FEFBF8',
      wash: 'radial-gradient(115% 90% at 18% 12%, rgba(252, 231, 243, 0.56) 0%, transparent 55%), radial-gradient(95% 85% at 86% 22%, rgba(209, 250, 229, 0.5) 0%, transparent 54%), radial-gradient(105% 90% at 72% 88%, rgba(254, 215, 170, 0.5) 0%, transparent 56%)',
      blobs: ['#FCE7F3', '#D1FAE5', '#FED7AA'],
      brush: 'repeating-linear-gradient(22deg, rgba(253, 230, 138, 0.07) 0px, rgba(253, 230, 138, 0.07) 34px, transparent 34px, transparent 88px)',
      cardOpacity: 0.9,
    },
    dark: {
      base: '#11131D',
      wash: 'radial-gradient(115% 90% at 18% 12%, rgba(157, 23, 77, 0.24) 0%, transparent 55%), radial-gradient(95% 85% at 86% 22%, rgba(6, 95, 70, 0.24) 0%, transparent 55%), radial-gradient(105% 90% at 72% 88%, rgba(120, 53, 15, 0.2) 0%, transparent 56%)',
      blobs: ['#831843', '#065F46', '#78350F'],
      brush: 'repeating-linear-gradient(22deg, rgba(244, 114, 182, 0.035) 0px, rgba(244, 114, 182, 0.035) 34px, transparent 34px, transparent 88px)',
      cardOpacity: 0.85,
    },
  },
];

const VISIT_PALETTE_SESSION_KEY = 'quizlink_visit_art_palette_id';
const LAST_PALETTE_LOCAL_KEY = 'quizlink_last_art_palette_id';

let activeStepKey: string | null = null;
let activePaletteIndex = -1;

export function resetGradientSequence(): void {
  activeStepKey = null;
  activePaletteIndex = -1;
}

/**
 * Selects a gradient palette for a screen/tab/question step key.
 * - Never changes while `stepKey` remains identical (no flicker while typing or timer runs).
 * - Never repeats the same palette on two consecutive pages, tabs, or questions.
 */
export function selectGradientForStep(stepKey: string): PainterlyPalette {
  const cleanKey = stepKey || 'default';
  if (cleanKey === activeStepKey && activePaletteIndex >= 0 && PAINTERLY_PALETTES[activePaletteIndex]) {
    return PAINTERLY_PALETTES[activePaletteIndex];
  }

  const total = PAINTERLY_PALETTES.length;
  if (total === 0) {
    throw new Error('PAINTERLY_PALETTES cannot be empty');
  }

  let nextIdx = 0;
  if (total > 1) {
    const candidates: number[] = [];
    for (let i = 0; i < total; i++) {
      if (i !== activePaletteIndex) {
        candidates.push(i);
      }
    }
    nextIdx = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
  }

  activeStepKey = cleanKey;
  activePaletteIndex = nextIdx;
  return PAINTERLY_PALETTES[nextIdx];
}

export function getVisitArtPalette(): PainterlyPalette {
  try {
    const existingId = sessionStorage.getItem(VISIT_PALETTE_SESSION_KEY);
    if (existingId) {
      const found = PAINTERLY_PALETTES.find((p) => p.id === existingId);
      if (found) return found;
    }

    const lastId = localStorage.getItem(LAST_PALETTE_LOCAL_KEY);
    const candidates =
      PAINTERLY_PALETTES.length > 1 && lastId
        ? PAINTERLY_PALETTES.filter((p) => p.id !== lastId)
        : PAINTERLY_PALETTES;

    const picked = candidates[Math.floor(Math.random() * candidates.length)] || PAINTERLY_PALETTES[0];
    sessionStorage.setItem(VISIT_PALETTE_SESSION_KEY, picked.id);
    localStorage.setItem(LAST_PALETTE_LOCAL_KEY, picked.id);
    return picked;
  } catch {
    return PAINTERLY_PALETTES[0];
  }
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
