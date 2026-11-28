export interface PainterlyPalette {
  id: string;
  name: string;
  light: {
    base: string;
    wash: string;
    blobs: [string, string, string, string, string];
    brush: string;
  };
  dark: {
    base: string;
    wash: string;
    blobs: [string, string, string, string, string];
    brush: string;
  };
}

export const PAINTERLY_PALETTES: PainterlyPalette[] = [
  {
    id: 'morning-meadow',
    name: 'Morning Meadow',
    light: {
      base: '#FDFBF5',
      wash: 'radial-gradient(120% 90% at 12% 10%, rgba(186, 230, 253, 0.55) 0%, transparent 55%), radial-gradient(95% 85% at 88% 18%, rgba(209, 250, 229, 0.55) 0%, transparent 52%), radial-gradient(110% 95% at 75% 88%, rgba(252, 231, 243, 0.52) 0%, transparent 56%), radial-gradient(90% 80% at 18% 84%, rgba(237, 233, 254, 0.45) 0%, transparent 55%)',
      blobs: ['#FDE68A', '#BAE6FD', '#A7F3D0', '#FBCFE8', '#DDD6FE'],
      brush: 'repeating-linear-gradient(-22deg, rgba(186, 230, 253, 0.08) 0px, rgba(186, 230, 253, 0.08) 28px, transparent 28px, transparent 74px), repeating-linear-gradient(16deg, rgba(251, 207, 232, 0.07) 0px, rgba(251, 207, 232, 0.07) 36px, transparent 36px, transparent 92px)',
    },
    dark: {
      base: '#0B1120',
      wash: 'radial-gradient(120% 90% at 15% 12%, rgba(14, 116, 144, 0.28) 0%, transparent 56%), radial-gradient(95% 85% at 85% 20%, rgba(16, 185, 129, 0.18) 0%, transparent 54%), radial-gradient(110% 95% at 74% 88%, rgba(157, 23, 77, 0.22) 0%, transparent 58%), radial-gradient(90% 80% at 18% 85%, rgba(91, 33, 182, 0.24) 0%, transparent 55%)',
      blobs: ['#78350F', '#0C4A6E', '#065F46', '#831843', '#4C1D95'],
      brush: 'repeating-linear-gradient(-22deg, rgba(56, 189, 248, 0.04) 0px, rgba(56, 189, 248, 0.04) 28px, transparent 28px, transparent 74px), repeating-linear-gradient(16deg, rgba(244, 114, 182, 0.035) 0px, rgba(244, 114, 182, 0.035) 36px, transparent 36px, transparent 92px)',
    },
  },
  {
    id: 'rosewater-mist',
    name: 'Rosewater Mist',
    light: {
      base: '#FFFDF9',
      wash: 'radial-gradient(110% 90% at 18% 15%, rgba(251, 207, 232, 0.52) 0%, transparent 54%), radial-gradient(100% 90% at 84% 12%, rgba(254, 243, 199, 0.6) 0%, transparent 56%), radial-gradient(100% 95% at 80% 85%, rgba(221, 214, 254, 0.5) 0%, transparent 55%), radial-gradient(95% 85% at 14% 82%, rgba(186, 230, 253, 0.45) 0%, transparent 56%)',
      blobs: ['#FBCFE8', '#FEF3C7', '#DDD6FE', '#BAE6FD', '#D1FAE5'],
      brush: 'repeating-linear-gradient(24deg, rgba(251, 207, 232, 0.09) 0px, rgba(251, 207, 232, 0.09) 32px, transparent 32px, transparent 84px), repeating-linear-gradient(-14deg, rgba(221, 214, 254, 0.07) 0px, rgba(221, 214, 254, 0.07) 40px, transparent 40px, transparent 98px)',
    },
    dark: {
      base: '#120D1D',
      wash: 'radial-gradient(110% 90% at 18% 15%, rgba(157, 23, 77, 0.25) 0%, transparent 56%), radial-gradient(100% 90% at 84% 12%, rgba(120, 53, 15, 0.22) 0%, transparent 56%), radial-gradient(100% 95% at 80% 85%, rgba(109, 40, 217, 0.24) 0%, transparent 55%), radial-gradient(95% 85% at 14% 82%, rgba(3, 105, 161, 0.22) 0%, transparent 56%)',
      blobs: ['#831843', '#713F12', '#5B21B6', '#075985', '#065F46'],
      brush: 'repeating-linear-gradient(24deg, rgba(244, 114, 182, 0.04) 0px, rgba(244, 114, 182, 0.04) 32px, transparent 32px, transparent 84px), repeating-linear-gradient(-14deg, rgba(167, 139, 250, 0.035) 0px, rgba(167, 139, 250, 0.035) 40px, transparent 40px, transparent 98px)',
    },
  },
  {
    id: 'sky-atelier',
    name: 'Sky Atelier',
    light: {
      base: '#FAFBFD',
      wash: 'radial-gradient(115% 90% at 80% 10%, rgba(186, 230, 253, 0.6) 0%, transparent 55%), radial-gradient(95% 85% at 14% 20%, rgba(254, 249, 195, 0.55) 0%, transparent 54%), radial-gradient(105% 90% at 24% 86%, rgba(167, 243, 208, 0.48) 0%, transparent 55%), radial-gradient(95% 85% at 86% 82%, rgba(233, 213, 255, 0.48) 0%, transparent 55%)',
      blobs: ['#BAE6FD', '#FEF9C3', '#A7F3D0', '#E9D5FF', '#FDE2E4'],
      brush: 'repeating-linear-gradient(-18deg, rgba(125, 211, 252, 0.08) 0px, rgba(125, 211, 252, 0.08) 26px, transparent 26px, transparent 70px), repeating-linear-gradient(28deg, rgba(167, 243, 208, 0.07) 0px, rgba(167, 243, 208, 0.07) 34px, transparent 34px, transparent 88px)',
    },
    dark: {
      base: '#09131F',
      wash: 'radial-gradient(115% 90% at 80% 10%, rgba(2, 132, 199, 0.28) 0%, transparent 56%), radial-gradient(95% 85% at 14% 20%, rgba(161, 98, 7, 0.2) 0%, transparent 55%), radial-gradient(105% 90% at 24% 86%, rgba(5, 150, 105, 0.22) 0%, transparent 56%), radial-gradient(95% 85% at 86% 82%, rgba(126, 34, 206, 0.22) 0%, transparent 56%)',
      blobs: ['#0369A1', '#713F12', '#047857', '#6B21A8', '#9D174D'],
      brush: 'repeating-linear-gradient(-18deg, rgba(56, 189, 248, 0.04) 0px, rgba(56, 189, 248, 0.04) 26px, transparent 26px, transparent 70px), repeating-linear-gradient(28deg, rgba(52, 211, 153, 0.035) 0px, rgba(52, 211, 153, 0.035) 34px, transparent 34px, transparent 88px)',
    },
  },
  {
    id: 'lavender-linen',
    name: 'Lavender Linen',
    light: {
      base: '#FCF9FE',
      wash: 'radial-gradient(115% 95% at 20% 16%, rgba(221, 214, 254, 0.58) 0%, transparent 55%), radial-gradient(100% 90% at 85% 22%, rgba(252, 231, 243, 0.52) 0%, transparent 54%), radial-gradient(100% 95% at 72% 88%, rgba(254, 243, 199, 0.56) 0%, transparent 56%), radial-gradient(95% 85% at 12% 80%, rgba(209, 250, 229, 0.45) 0%, transparent 55%)',
      blobs: ['#DDD6FE', '#FCE7F3', '#FEF3C7', '#D1FAE5', '#BAE6FD'],
      brush: 'repeating-linear-gradient(19deg, rgba(196, 181, 253, 0.09) 0px, rgba(196, 181, 253, 0.09) 30px, transparent 30px, transparent 80px), repeating-linear-gradient(-25deg, rgba(253, 230, 138, 0.07) 0px, rgba(253, 230, 138, 0.07) 36px, transparent 36px, transparent 94px)',
    },
    dark: {
      base: '#110E1E',
      wash: 'radial-gradient(115% 95% at 20% 16%, rgba(109, 40, 217, 0.28) 0%, transparent 56%), radial-gradient(100% 90% at 85% 22%, rgba(190, 24, 93, 0.2) 0%, transparent 55%), radial-gradient(100% 95% at 72% 88%, rgba(146, 64, 14, 0.2) 0%, transparent 56%), radial-gradient(95% 85% at 12% 80%, rgba(13, 148, 136, 0.2) 0%, transparent 56%)',
      blobs: ['#5B21B6', '#9D174D', '#78350F', '#0F766E', '#075985'],
      brush: 'repeating-linear-gradient(19deg, rgba(167, 139, 250, 0.045) 0px, rgba(167, 139, 250, 0.045) 30px, transparent 30px, transparent 80px), repeating-linear-gradient(-25deg, rgba(251, 191, 36, 0.03) 0px, rgba(251, 191, 36, 0.03) 36px, transparent 36px, transparent 94px)',
    },
  },
  {
    id: 'pastel-studio',
    name: 'Pastel Studio',
    light: {
      base: '#FCFCF7',
      wash: 'radial-gradient(110% 90% at 12% 14%, rgba(167, 243, 208, 0.5) 0%, transparent 54%), radial-gradient(100% 88% at 88% 16%, rgba(251, 207, 232, 0.52) 0%, transparent 54%), radial-gradient(110% 90% at 82% 86%, rgba(186, 230, 253, 0.52) 0%, transparent 55%), radial-gradient(95% 85% at 18% 86%, rgba(254, 243, 199, 0.55) 0%, transparent 55%)',
      blobs: ['#A7F3D0', '#FBCFE8', '#BAE6FD', '#FEF3C7', '#E9D5FF'],
      brush: 'repeating-linear-gradient(-30deg, rgba(167, 243, 208, 0.08) 0px, rgba(167, 243, 208, 0.08) 28px, transparent 28px, transparent 76px), repeating-linear-gradient(12deg, rgba(186, 230, 253, 0.08) 0px, rgba(186, 230, 253, 0.08) 34px, transparent 34px, transparent 88px)',
    },
    dark: {
      base: '#0A1516',
      wash: 'radial-gradient(110% 90% at 12% 14%, rgba(5, 150, 105, 0.24) 0%, transparent 55%), radial-gradient(100% 88% at 88% 16%, rgba(157, 23, 77, 0.22) 0%, transparent 55%), radial-gradient(110% 90% at 82% 86%, rgba(14, 116, 144, 0.25) 0%, transparent 56%), radial-gradient(95% 85% at 18% 86%, rgba(120, 53, 15, 0.22) 0%, transparent 56%)',
      blobs: ['#047857', '#831843', '#0E7490', '#713F12', '#5B21B6'],
      brush: 'repeating-linear-gradient(-30deg, rgba(52, 211, 153, 0.04) 0px, rgba(52, 211, 153, 0.04) 28px, transparent 28px, transparent 76px), repeating-linear-gradient(12deg, rgba(56, 189, 248, 0.035) 0px, rgba(56, 189, 248, 0.035) 34px, transparent 34px, transparent 88px)',
    },
  },
  {
    id: 'cloud-watercolors',
    name: 'Cloud Watercolors',
    light: {
      base: '#FEFBF6',
      wash: 'radial-gradient(120% 90% at 50% 8%, rgba(254, 243, 199, 0.62) 0%, transparent 56%), radial-gradient(95% 85% at 10% 45%, rgba(233, 213, 255, 0.5) 0%, transparent 54%), radial-gradient(95% 85% at 90% 52%, rgba(186, 230, 253, 0.52) 0%, transparent 54%), radial-gradient(110% 90% at 45% 92%, rgba(252, 231, 243, 0.5) 0%, transparent 56%)',
      blobs: ['#FEF3C7', '#E9D5FF', '#BAE6FD', '#FCE7F3', '#A7F3D0'],
      brush: 'repeating-linear-gradient(15deg, rgba(253, 230, 138, 0.08) 0px, rgba(253, 230, 138, 0.08) 30px, transparent 30px, transparent 78px), repeating-linear-gradient(-20deg, rgba(233, 213, 255, 0.08) 0px, rgba(233, 213, 255, 0.08) 36px, transparent 36px, transparent 92px)',
    },
    dark: {
      base: '#0E101A',
      wash: 'radial-gradient(120% 90% at 50% 8%, rgba(146, 64, 14, 0.22) 0%, transparent 56%), radial-gradient(95% 85% at 10% 45%, rgba(107, 33, 168, 0.24) 0%, transparent 55%), radial-gradient(95% 85% at 90% 52%, rgba(3, 105, 161, 0.25) 0%, transparent 55%), radial-gradient(110% 90% at 45% 92%, rgba(157, 23, 77, 0.22) 0%, transparent 56%)',
      blobs: ['#78350F', '#6B21A8', '#0369A1', '#831843', '#065F46'],
      brush: 'repeating-linear-gradient(15deg, rgba(251, 191, 36, 0.03) 0px, rgba(251, 191, 36, 0.03) 30px, transparent 30px, transparent 78px), repeating-linear-gradient(-20deg, rgba(192, 132, 252, 0.04) 0px, rgba(192, 132, 252, 0.04) 36px, transparent 36px, transparent 92px)',
    },
  },
];

const VISIT_PALETTE_SESSION_KEY = 'quizlink_visit_art_palette_id';
const LAST_PALETTE_LOCAL_KEY = 'quizlink_last_art_palette_id';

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
