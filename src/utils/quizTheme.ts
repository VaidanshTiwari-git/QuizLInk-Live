import type { CSSProperties } from 'react';
import {
  QuizCardStyle,
  QuizFontFamily,
  QuizTextAlign,
  QuizTheme,
} from '../types/quiz';
import { getReadableTextColor, isDarkBackground } from './format';

export const FONT_FAMILY_OPTIONS: {
  id: QuizFontFamily;
  label: string;
  css: string;
}[] = [
  {
    id: 'system',
    label: 'System',
    css: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: 'sans',
    label: 'Modern Sans',
    css: '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
  },
  {
    id: 'serif',
    label: 'Classic Serif',
    css: '"Lora", Georgia, Cambria, "Times New Roman", serif',
  },
  {
    id: 'rounded',
    label: 'Rounded',
    css: '"Nunito", "Plus Jakarta Sans", system-ui, sans-serif',
  },
  {
    id: 'mono',
    label: 'Monospace',
    css: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  {
    id: 'handwritten',
    label: 'Handwritten',
    css: '"Caveat", "Comic Sans MS", cursive, sans-serif',
  },
];

export function resolveFontFamilyCss(fontFamily?: QuizFontFamily): string {
  const found = FONT_FAMILY_OPTIONS.find((f) => f.id === fontFamily);
  return found ? found.css : FONT_FAMILY_OPTIONS[1].css;
}

export interface ResolvedQuizAppearance {
  cardStyle: QuizCardStyle;
  cardSurfaceClass: string;
  cardSurfaceStyle: CSSProperties;
  textColor: string;
  isLightText: boolean;
  buttonColor: string;
  buttonTextColor: string;
  accentColor: string;
  pageBackgroundColor?: string;
  fontFamilyCss: string;
  textAlign: QuizTextAlign;
  lineSpacing: number;
  titleSizePx: number;
  bodySizePx: number;
  titleStyle: CSSProperties;
  bodyStyle: CSSProperties;
  optionIdleClass: string;
  optionIdleStyle: CSSProperties;
  dividerStyle: CSSProperties;
}

export function resolveQuizAppearance(
  theme: QuizTheme,
  appDarkMode = false
): ResolvedQuizAppearance {
  const cardStyle: QuizCardStyle = (
    ['glass', 'solid', 'minimal', 'custom'].includes(theme.cardStyle)
      ? theme.cardStyle
      : 'solid'
  ) as QuizCardStyle;

  const fontFamilyCss = resolveFontFamilyCss(theme.fontFamily || 'sans');
  const titleSizePx = Math.max(18, Math.min(48, Number(theme.titleSize ?? 28) || 28));
  const bodySizePx = Math.max(12, Math.min(24, Number(theme.bodySize ?? 16) || 16));
  const titleBold = theme.titleBold !== undefined ? Boolean(theme.titleBold) : true;
  const titleItalic = Boolean(theme.titleItalic);
  const bodyBold = Boolean(theme.bodyBold);
  const bodyItalic = Boolean(theme.bodyItalic);
  const textAlign: QuizTextAlign = (
    ['left', 'center', 'right'].includes(String(theme.textAlign))
      ? theme.textAlign
      : 'left'
  ) as QuizTextAlign;
  const lineSpacing = Math.max(1.2, Math.min(2.0, Number(theme.lineSpacing ?? 1.5) || 1.5));

  const fallbackAccent = theme.primary || '#1E293B';
  const accentColor =
    cardStyle === 'custom'
      ? theme.accentColor || fallbackAccent
      : fallbackAccent;
  const buttonColor =
    cardStyle === 'custom'
      ? theme.buttonColor || fallbackAccent
      : fallbackAccent;
  const buttonTextColor =
    theme.buttonTextColor || getReadableTextColor(buttonColor);

  let cardSurfaceClass = '';
  let cardSurfaceStyle: CSSProperties = {};
  let textColor = '#0F172A';
  let pageBackgroundColor: string | undefined;

  if (cardStyle === 'glass') {
    textColor = '#0F172A';
    cardSurfaceClass = 'backdrop-blur-md shadow-xl';
    cardSurfaceStyle = {
      backgroundColor: 'rgba(255, 255, 255, 0.74)',
      backgroundImage:
        'linear-gradient(150deg, rgba(255, 255, 255, 0.84) 0%, rgba(240, 249, 255, 0.72) 55%, rgba(245, 243, 255, 0.76) 100%)',
      borderColor: 'rgba(255, 255, 255, 0.82)',
      borderRadius: '16px',
      color: textColor,
      fontFamily: fontFamilyCss,
      textAlign,
      lineHeight: lineSpacing,
    };
  } else if (cardStyle === 'solid') {
    textColor = '#0F172A';
    cardSurfaceClass = 'shadow-lg';
    cardSurfaceStyle = {
      backgroundColor: '#FFFFFF',
      borderColor: 'rgba(226, 232, 240, 0.95)',
      color: textColor,
      fontFamily: fontFamilyCss,
      textAlign,
      lineHeight: lineSpacing,
    };
  } else if (cardStyle === 'minimal') {
    textColor = appDarkMode ? '#F8FAFC' : '#0F172A';
    cardSurfaceClass = 'shadow-none';
    cardSurfaceStyle = {
      backgroundColor: 'transparent',
      borderColor: appDarkMode
        ? 'rgba(248, 250, 252, 0.24)'
        : 'rgba(15, 23, 42, 0.18)',
      color: textColor,
      fontFamily: fontFamilyCss,
      textAlign,
      lineHeight: lineSpacing,
    };
  } else {
    // custom
    const customCardBg = theme.cardColor || '#FFFFFF';
    const customCardText =
      theme.cardTextColor ||
      theme.textColor ||
      (isDarkBackground(customCardBg) ? '#F8FAFC' : '#0F172A');
    textColor = customCardText;
    pageBackgroundColor = theme.background || '#F8FAFC';
    const cardIsDark = isDarkBackground(customCardBg);
    cardSurfaceClass = 'shadow-lg';
    cardSurfaceStyle = {
      backgroundColor: customCardBg,
      borderColor: cardIsDark
        ? 'rgba(255, 255, 255, 0.16)'
        : 'rgba(15, 23, 42, 0.12)',
      color: customCardText,
      fontFamily: fontFamilyCss,
      textAlign,
      lineHeight: lineSpacing,
    };
  }

  const isLightText = !isDarkBackground(textColor);

  const titleStyle: CSSProperties = {
    fontFamily: fontFamilyCss,
    fontSize: `clamp(1.125rem, 5.5vw, ${titleSizePx}px)`,
    fontWeight: titleBold ? 700 : 400,
    fontStyle: titleItalic ? 'italic' : 'normal',
    textAlign,
    lineHeight: Math.min(1.4, Math.max(1.1, lineSpacing - 0.15)),
    overflowWrap: 'anywhere',
  };

  const bodyStyle: CSSProperties = {
    fontFamily: fontFamilyCss,
    fontSize: `${bodySizePx}px`,
    fontWeight: bodyBold ? 600 : 400,
    fontStyle: bodyItalic ? 'italic' : 'normal',
    textAlign,
    lineHeight: lineSpacing,
    overflowWrap: 'anywhere',
  };

  const optionIdleClass =
    cardStyle === 'minimal'
      ? isLightText
        ? 'bg-transparent border-white/25 text-white hover:border-white/50'
        : 'bg-white/45 backdrop-blur-xs border-slate-900/20 text-slate-900 hover:border-slate-900/45'
      : isLightText
      ? 'bg-slate-800/85 border-slate-700 text-white hover:border-slate-500 shadow-xs'
      : 'bg-white/90 backdrop-blur-sm border-slate-200 text-slate-900 hover:border-slate-400 shadow-xs';

  const optionIdleStyle: CSSProperties = {
    fontFamily: fontFamilyCss,
    fontSize: `${bodySizePx}px`,
    fontWeight: bodyBold ? 600 : 500,
    fontStyle: bodyItalic ? 'italic' : 'normal',
    lineHeight: lineSpacing,
  };

  const dividerStyle: CSSProperties = {
    borderColor: isLightText
      ? 'rgba(255, 255, 255, 0.16)'
      : 'rgba(15, 23, 42, 0.12)',
  };

  return {
    cardStyle,
    cardSurfaceClass,
    cardSurfaceStyle,
    textColor,
    isLightText,
    buttonColor,
    buttonTextColor,
    accentColor,
    pageBackgroundColor,
    fontFamilyCss,
    textAlign,
    lineSpacing,
    titleSizePx,
    bodySizePx,
    titleStyle,
    bodyStyle,
    optionIdleClass,
    optionIdleStyle,
    dividerStyle,
  };
}
