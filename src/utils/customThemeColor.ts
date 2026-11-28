export interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

export interface HsvTuple {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export interface HslTuple {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export function normalizeHexColor(input: string | null | undefined, fallback = '#3b82f6'): string {
  const raw = (input || '').trim();
  const match = raw.match(/^#?([0-9a-fA-F]{6})$/);
  if (match) {
    return `#${match[1].toLowerCase()}`;
  }
  const short = raw.match(/^#?([0-9a-fA-F]{3})$/);
  if (short) {
    const [r, g, b] = short[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): RgbTuple {
  const clean = normalizeHexColor(hex).slice(1);
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function hsvToRgb(h: number, s: number, v: number): RgbTuple {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const val = Math.max(0, Math.min(1, v));

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hue < 60) {
    rp = c;
    gp = x;
  } else if (hue < 120) {
    rp = x;
    gp = c;
  } else if (hue < 180) {
    gp = c;
    bp = x;
  } else if (hue < 240) {
    gp = x;
    bp = c;
  } else if (hue < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hsvToHex(h: number, s: number, v = 1): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function rgbToHsv(r: number, g: number, b: number): HsvTuple {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d > 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / d) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / d + 2);
    } else {
      h = 60 * ((rn - gn) / d + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

export function hexToHsv(hex: string): HsvTuple {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function rgbToHsl(r: number, g: number, b: number): HslTuple {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;

  let h = 0;
  let s = 0;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) {
      h = 60 * (((gn - bn) / d) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / d + 2);
    } else {
      h = 60 * ((rn - gn) / d + 4);
    }
  }
  if (h < 0) h += 360;
  return { h, s: s * 100, l: l * 100 };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hue < 60) {
    rp = c;
    gp = x;
  } else if (hue < 120) {
    rp = x;
    gp = c;
  } else if (hue < 180) {
    gp = c;
    bp = x;
  } else if (hue < 240) {
    gp = x;
    bp = c;
  } else if (hue < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return rgbToHex((rp + m) * 255, (gp + m) * 255, (bp + m) * 255);
}

export function hexToRgbaString(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function wcagLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const chan = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

export function wcagContrast(hexA: string, hexB: string): number {
  const l1 = wcagLuminance(hexA);
  const l2 = wcagLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function isCustomColorDark(hex: string): boolean {
  return wcagLuminance(normalizeHexColor(hex)) < 0.34;
}

export interface CustomThemeTokens {
  chosenHex: string;
  isDark: boolean;
  base: string;
  wash: string;
  blobs: [string, string, string];
  headerGradient: string;
  cardGradient: string;
  cardBorder: string;
  buttonBg: string;
  buttonHoverBg: string;
  buttonBorder: string;
  buttonText: string;
  footerGradient: string;
  bandHeroGradient: string;
  bandFeaturesGradient: string;
  subbarGradient: string;
}

export function buildCustomThemeTokens(rawHex: string): CustomThemeTokens {
  const chosenHex = normalizeHexColor(rawHex);
  const { h, s } = rgbToHsl(
    hexToRgb(chosenHex).r,
    hexToRgb(chosenHex).g,
    hexToRgb(chosenHex).b
  );
  const isDark = isCustomColorDark(chosenHex);

  if (isDark) {
    // Same-hue gradient across rich-to-deep shades so light text stays >= 4.5:1 everywhere
    const sBase = Math.min(84, Math.max(16, s));
    const deep = hslToHex(h, Math.min(86, sBase + 6), 10);
    const mid = hslToHex(h, sBase, 18);
    const rich = hslToHex(h, Math.max(18, sBase - 4), 26);
    const btnTop = hslToHex(h, Math.min(88, sBase + 4), 34);
    const btnBottom = hslToHex(h, Math.min(88, sBase + 6), 23);
    const btnHoverTop = hslToHex(h, Math.min(88, sBase + 4), 39);
    const btnHoverBottom = hslToHex(h, Math.min(88, sBase + 6), 27);

    const minWhiteContrast = Math.min(
      wcagContrast(btnTop, '#ffffff'),
      wcagContrast(btnBottom, '#ffffff')
    );
    const minDarkContrast = Math.min(
      wcagContrast(btnTop, '#0f172a'),
      wcagContrast(btnBottom, '#0f172a')
    );
    const buttonText = minWhiteContrast >= minDarkContrast ? '#ffffff' : '#0f172a';

    return {
      chosenHex,
      isDark: true,
      base: deep,
      wash: `linear-gradient(135deg, ${rich} 0%, ${mid} 48%, ${deep} 100%)`,
      blobs: [rich, mid, deep],
      headerGradient: `linear-gradient(115deg, ${hexToRgbaString(mid, 0.94)} 0%, ${hexToRgbaString(deep, 0.96)} 100%)`,
      cardGradient: `linear-gradient(145deg, ${hexToRgbaString(rich, 0.82)} 0%, ${hexToRgbaString(deep, 0.9)} 100%)`,
      cardBorder: hexToRgbaString(hslToHex(h, Math.min(70, sBase), 65), 0.28),
      buttonBg: `linear-gradient(135deg, ${btnTop} 0%, ${btnBottom} 100%)`,
      buttonHoverBg: `linear-gradient(135deg, ${btnHoverTop} 0%, ${btnHoverBottom} 100%)`,
      buttonBorder: hexToRgbaString(hslToHex(h, Math.min(70, sBase), 72), 0.34),
      buttonText,
      footerGradient: `linear-gradient(115deg, ${hexToRgbaString(deep, 0.96)} 0%, ${hexToRgbaString(mid, 0.94)} 100%)`,
      bandHeroGradient: `linear-gradient(135deg, ${hexToRgbaString(rich, 0.72)} 0%, ${hexToRgbaString(mid, 0.8)} 52%, ${hexToRgbaString(deep, 0.88)} 100%)`,
      bandFeaturesGradient: `linear-gradient(135deg, ${hexToRgbaString(deep, 0.88)} 0%, ${hexToRgbaString(mid, 0.82)} 55%, ${hexToRgbaString(rich, 0.74)} 100%)`,
      subbarGradient: `linear-gradient(115deg, ${hexToRgbaString(mid, 0.94)} 0%, ${hexToRgbaString(deep, 0.95)} 100%)`,
    };
  }

  // Light polarity: smooth light-tint to richer-pastel shade of the same hue, dark ink >= 4.5:1 everywhere
  const sLight = Math.min(92, s);
  const tint = hslToHex(h, Math.max(0, sLight * 0.65), 96);
  const mid = hslToHex(h, Math.max(0, sLight * 0.82), 89);
  const shade = hslToHex(h, Math.max(0, sLight * 0.95), 79);
  const btnTop = hslToHex(h, Math.max(0, sLight * 0.9), 86);
  const btnBottom = hslToHex(h, Math.max(0, sLight * 0.95), 74);
  const btnHoverTop = hslToHex(h, Math.max(0, sLight * 0.9), 82);
  const btnHoverBottom = hslToHex(h, Math.max(0, sLight * 0.95), 69);

  const minDarkContrast = Math.min(
    wcagContrast(btnTop, '#0f172a'),
    wcagContrast(btnBottom, '#0f172a')
  );
  const minWhiteContrast = Math.min(
    wcagContrast(btnTop, '#ffffff'),
    wcagContrast(btnBottom, '#ffffff')
  );
  const buttonText = minDarkContrast >= minWhiteContrast ? '#0f172a' : '#ffffff';

  return {
    chosenHex,
    isDark: false,
    base: tint,
    wash: `linear-gradient(135deg, ${tint} 0%, ${mid} 50%, ${shade} 100%)`,
    blobs: [tint, mid, shade],
    headerGradient: `linear-gradient(115deg, rgba(255, 255, 255, 0.92) 0%, ${mid} 56%, ${shade} 100%)`,
    cardGradient: `linear-gradient(145deg, rgba(255, 255, 255, 0.94) 0%, ${tint} 54%, ${mid} 100%)`,
    cardBorder: hexToRgbaString(hslToHex(h, Math.min(55, sLight), 58), 0.34),
    buttonBg: `linear-gradient(135deg, ${btnTop} 0%, ${btnBottom} 100%)`,
    buttonHoverBg: `linear-gradient(135deg, ${btnHoverTop} 0%, ${btnHoverBottom} 100%)`,
    buttonBorder: 'rgba(15, 23, 42, 0.16)',
    buttonText,
    footerGradient: `linear-gradient(115deg, ${mid} 0%, ${shade} 55%, ${tint} 100%)`,
    bandHeroGradient: `linear-gradient(135deg, rgba(255, 255, 255, 0.88) 0%, ${tint} 48%, ${mid} 100%)`,
    bandFeaturesGradient: `linear-gradient(135deg, ${mid} 0%, rgba(255, 255, 255, 0.9) 52%, ${shade} 100%)`,
    subbarGradient: `linear-gradient(115deg, rgba(255, 255, 255, 0.9) 0%, ${mid} 58%, ${shade} 100%)`,
  };
}
