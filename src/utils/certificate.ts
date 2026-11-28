import {
  CertificateBackgroundType,
  CertificateCornerStyle,
  CertificateDesign,
  CertificateDesignMode,
  CertificateElement,
  CertificateElementPosition,
  CertificateElementType,
  CertificateNamePosition,
  CertificateType,
  CertificateTypeDesignMode,
  CertificateTypeRule,
  CertificateTypeRuleKind,
  FormFieldDoc,
  QuizDoc,
  QuizFontFamily,
  QuizResponseDoc,
  QuizTextAlign,
} from '../types/quiz';
import { isSafeImageSource, normalizeImageUrl } from './format';
import { resolveFontFamilyCss } from './quizTheme';

export const CERT_WIDTH = 1123;
export const CERT_HEIGHT = 794;

export interface CertificateData {
  studentName: string;
  quizTitle: string;
  scoreText: string;
  percentText: string;
  rankText?: string;
  dateText: string;
  certificateId: string;
  organiserName?: string;
  isPendingGrading?: boolean;
}

export const DEFAULT_CERTIFICATE_NAME_POS: CertificateNamePosition = {
  x: 50,
  y: 52,
  width: 46,
};

export const DEFAULT_CERTIFICATE_DESIGN: CertificateDesign = {
  designMode: 'custom',
  templateImageUrl: '',
  titleText: 'Certificate of Achievement',
  subtitleText: 'This certificate is proudly presented to',
  bodyText:
    'For successfully completing {quiz} with a score of {score} ({percent}) on {date}.',
  organiserName: '',
  signatureUrl: '',
  logoUrl: '',
  backgroundType: 'solid',
  backgroundColor: '#FFFDF7',
  gradientStartColor: '#FFFDF7',
  gradientEndColor: '#E0E7FF',
  backgroundImageUrl: '',
  borderColor: '#B48A3E',
  borderWidth: 10,
  cornerStyle: 'ornate',
  fontFamily: 'serif',
  titleSize: 38,
  subtitleSize: 16,
  nameSize: 38,
  bodySize: 17,
  textColor: '#1E293B',
  accentColor: '#9A6B21',
  nameColor: '#0F172A',
  textAlign: 'center',
  titlePosition: { x: 50, y: 24 },
  namePosition: { x: 50, y: 46 },
  scorePosition: { x: 50, y: 63 },
  datePosition: { x: 50, y: 71 },
  idPosition: { x: 24, y: 84 },
  signaturePosition: { x: 76, y: 82 },
};

function sanitizeHexColor(value: unknown, fallback: string): string {
  const str = typeof value === 'string' ? value.trim() : '';
  if (/^#[0-9a-fA-F]{6}$/.test(str) || /^#[0-9a-fA-F]{3}$/.test(str)) {
    return str;
  }
  return fallback;
}

function sanitizeImageUrlField(value: unknown): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || !isSafeImageSource(trimmed)) return '';
  const normalized = trimmed.replace(
    /^data:image\/(jpeg|png|webp|gif);base64,/i,
    (_, fmt: string) => `data:image/${fmt.toLowerCase()};base64,`
  );
  return normalized.slice(0, 420_000);
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizePos(
  raw: unknown,
  fallback: CertificateElementPosition
): CertificateElementPosition {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    x: clampNum(obj.x, 5, 95, fallback.x),
    y: clampNum(obj.y, 5, 95, fallback.y),
  };
}

function clampPct(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.max(min, Math.min(max, num));
  return Math.round(clamped * 10) / 10;
}

export function sanitizeCertificateNamePos(
  raw?: Partial<CertificateNamePosition> | null
): CertificateNamePosition {
  const src = (raw || {}) as Record<string, unknown>;
  return {
    x: clampPct(src.x, 5, 95, DEFAULT_CERTIFICATE_NAME_POS.x),
    y: clampPct(src.y, 8, 94, DEFAULT_CERTIFICATE_NAME_POS.y),
    width: clampPct(src.width, 15, 85, DEFAULT_CERTIFICATE_NAME_POS.width),
  };
}

export function sanitizeCertificateDesign(
  raw?: Partial<CertificateDesign> | null
): CertificateDesign {
  const src = (raw || {}) as Record<string, unknown>;
  const validModes: CertificateDesignMode[] = ['custom', 'template'];
  const validBgTypes: CertificateBackgroundType[] = ['solid', 'gradient', 'image'];
  const validCorners: CertificateCornerStyle[] = ['square', 'rounded', 'ornate'];
  const validFonts: QuizFontFamily[] = [
    'system',
    'sans',
    'serif',
    'rounded',
    'mono',
    'handwritten',
  ];
  const validAligns: QuizTextAlign[] = ['left', 'center', 'right'];

  const designMode = validModes.includes(src.designMode as CertificateDesignMode)
    ? (src.designMode as CertificateDesignMode)
    : DEFAULT_CERTIFICATE_DESIGN.designMode;

  const backgroundType = validBgTypes.includes(src.backgroundType as CertificateBackgroundType)
    ? (src.backgroundType as CertificateBackgroundType)
    : DEFAULT_CERTIFICATE_DESIGN.backgroundType;

  const cornerStyle = validCorners.includes(src.cornerStyle as CertificateCornerStyle)
    ? (src.cornerStyle as CertificateCornerStyle)
    : DEFAULT_CERTIFICATE_DESIGN.cornerStyle;

  const fontFamily = validFonts.includes(src.fontFamily as QuizFontFamily)
    ? (src.fontFamily as QuizFontFamily)
    : DEFAULT_CERTIFICATE_DESIGN.fontFamily;

  const textAlign = validAligns.includes(src.textAlign as QuizTextAlign)
    ? (src.textAlign as QuizTextAlign)
    : DEFAULT_CERTIFICATE_DESIGN.textAlign;

  return {
    designMode,
    templateImageUrl: sanitizeImageUrlField(src.templateImageUrl),
    titleText:
      typeof src.titleText === 'string'
        ? src.titleText.slice(0, 160)
        : DEFAULT_CERTIFICATE_DESIGN.titleText,
    subtitleText:
      typeof src.subtitleText === 'string'
        ? src.subtitleText.slice(0, 240)
        : DEFAULT_CERTIFICATE_DESIGN.subtitleText,
    bodyText:
      typeof src.bodyText === 'string'
        ? src.bodyText.slice(0, 600)
        : DEFAULT_CERTIFICATE_DESIGN.bodyText,
    organiserName:
      typeof src.organiserName === 'string' ? src.organiserName.slice(0, 120) : '',
    signatureUrl: sanitizeImageUrlField(src.signatureUrl),
    logoUrl: sanitizeImageUrlField(src.logoUrl),
    backgroundType,
    backgroundColor: sanitizeHexColor(
      src.backgroundColor,
      DEFAULT_CERTIFICATE_DESIGN.backgroundColor
    ),
    gradientStartColor: sanitizeHexColor(
      src.gradientStartColor,
      DEFAULT_CERTIFICATE_DESIGN.gradientStartColor
    ),
    gradientEndColor: sanitizeHexColor(
      src.gradientEndColor,
      DEFAULT_CERTIFICATE_DESIGN.gradientEndColor
    ),
    backgroundImageUrl: sanitizeImageUrlField(src.backgroundImageUrl),
    borderColor: sanitizeHexColor(src.borderColor, DEFAULT_CERTIFICATE_DESIGN.borderColor),
    borderWidth: clampNum(src.borderWidth, 0, 24, DEFAULT_CERTIFICATE_DESIGN.borderWidth),
    cornerStyle,
    fontFamily,
    titleSize: clampNum(src.titleSize, 20, 56, DEFAULT_CERTIFICATE_DESIGN.titleSize),
    subtitleSize: clampNum(src.subtitleSize, 12, 28, DEFAULT_CERTIFICATE_DESIGN.subtitleSize),
    nameSize: clampNum(src.nameSize, 20, 64, DEFAULT_CERTIFICATE_DESIGN.nameSize),
    bodySize: clampNum(src.bodySize, 12, 26, DEFAULT_CERTIFICATE_DESIGN.bodySize),
    textColor: sanitizeHexColor(src.textColor, DEFAULT_CERTIFICATE_DESIGN.textColor),
    accentColor: sanitizeHexColor(src.accentColor, DEFAULT_CERTIFICATE_DESIGN.accentColor),
    nameColor: sanitizeHexColor(
      src.nameColor,
      DEFAULT_CERTIFICATE_DESIGN.nameColor || '#0F172A'
    ),
    textAlign,
    titlePosition: sanitizePos(src.titlePosition, DEFAULT_CERTIFICATE_DESIGN.titlePosition),
    namePosition: sanitizePos(src.namePosition, DEFAULT_CERTIFICATE_DESIGN.namePosition),
    scorePosition: sanitizePos(src.scorePosition, DEFAULT_CERTIFICATE_DESIGN.scorePosition),
    datePosition: sanitizePos(
      src.datePosition,
      DEFAULT_CERTIFICATE_DESIGN.datePosition || { x: 50, y: 71 }
    ),
    idPosition: sanitizePos(src.idPosition, DEFAULT_CERTIFICATE_DESIGN.idPosition),
    signaturePosition: sanitizePos(
      src.signaturePosition,
      DEFAULT_CERTIFICATE_DESIGN.signaturePosition
    ),
  };
}

export const CERTIFICATE_ELEMENT_CATALOG: Array<{
  type: CertificateElementType;
  label: string;
  defaultFontSize: number;
  defaultBold: boolean;
  defaultItalic: boolean;
  defaultColor: string;
  defaultX: number;
  defaultY: number;
  defaultWidth?: number;
  defaultText?: string;
}> = [
  {
    type: 'student_name',
    label: 'Student name',
    defaultFontSize: 40,
    defaultBold: true,
    defaultItalic: false,
    defaultColor: '#0F172A',
    defaultX: 50,
    defaultY: 48,
    defaultWidth: 54,
  },
  {
    type: 'quiz_title',
    label: 'Quiz title',
    defaultFontSize: 22,
    defaultBold: true,
    defaultItalic: false,
    defaultColor: '#1E293B',
    defaultX: 50,
    defaultY: 32,
    defaultWidth: 74,
  },
  {
    type: 'score',
    label: 'Score',
    defaultFontSize: 18,
    defaultBold: true,
    defaultItalic: false,
    defaultColor: '#1E293B',
    defaultX: 38,
    defaultY: 62,
    defaultWidth: 40,
  },
  {
    type: 'percentage',
    label: 'Percentage',
    defaultFontSize: 18,
    defaultBold: true,
    defaultItalic: false,
    defaultColor: '#1E293B',
    defaultX: 62,
    defaultY: 62,
    defaultWidth: 32,
  },
  {
    type: 'rank',
    label: 'Rank',
    defaultFontSize: 18,
    defaultBold: true,
    defaultItalic: false,
    defaultColor: '#9A6B21',
    defaultX: 50,
    defaultY: 68,
    defaultWidth: 32,
  },
  {
    type: 'date',
    label: 'Date',
    defaultFontSize: 15,
    defaultBold: false,
    defaultItalic: false,
    defaultColor: '#334155',
    defaultX: 50,
    defaultY: 75,
    defaultWidth: 42,
  },
  {
    type: 'certificate_id',
    label: 'Certificate ID',
    defaultFontSize: 13,
    defaultBold: true,
    defaultItalic: false,
    defaultColor: '#475569',
    defaultX: 24,
    defaultY: 85,
    defaultWidth: 40,
  },
  {
    type: 'organiser_name',
    label: 'Organiser name',
    defaultFontSize: 15,
    defaultBold: true,
    defaultItalic: false,
    defaultColor: '#1E293B',
    defaultX: 76,
    defaultY: 86,
    defaultWidth: 36,
  },
  {
    type: 'signature',
    label: 'Signature',
    defaultFontSize: 16,
    defaultBold: false,
    defaultItalic: false,
    defaultColor: '#1E293B',
    defaultX: 76,
    defaultY: 79,
    defaultWidth: 18,
  },
  {
    type: 'logo',
    label: 'Logo',
    defaultFontSize: 16,
    defaultBold: false,
    defaultItalic: false,
    defaultColor: '#1E293B',
    defaultX: 50,
    defaultY: 14,
    defaultWidth: 16,
  },
  {
    type: 'custom_text',
    label: 'Custom text',
    defaultFontSize: 20,
    defaultBold: false,
    defaultItalic: false,
    defaultColor: '#1E293B',
    defaultX: 50,
    defaultY: 22,
    defaultWidth: 74,
    defaultText: 'Certificate of Achievement',
  },
];

const VALID_ELEMENT_TYPES: CertificateElementType[] = CERTIFICATE_ELEMENT_CATALOG.map((c) => c.type);
const VALID_RULE_KINDS: CertificateTypeRuleKind[] = [
  'everyone',
  'passed',
  'min_score',
  'min_percent',
  'top_n',
  'field_match',
];

function makeLocalCertId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function createDefaultCertificateElement(
  type: CertificateElementType,
  id?: string,
  overrides?: Partial<CertificateElement>
): CertificateElement {
  const spec =
    CERTIFICATE_ELEMENT_CATALOG.find((c) => c.type === type) || CERTIFICATE_ELEMENT_CATALOG[0];
  return {
    id: id || makeLocalCertId('el'),
    type: spec.type,
    x: overrides?.x ?? spec.defaultX,
    y: overrides?.y ?? spec.defaultY,
    fontSize: overrides?.fontSize ?? spec.defaultFontSize,
    color: overrides?.color ?? spec.defaultColor,
    bold: overrides?.bold ?? spec.defaultBold,
    italic: overrides?.italic ?? spec.defaultItalic,
    align: overrides?.align ?? 'center',
    ...(spec.defaultText !== undefined || overrides?.text !== undefined
      ? { text: overrides?.text ?? spec.defaultText ?? '' }
      : {}),
    ...(spec.defaultWidth !== undefined || overrides?.width !== undefined
      ? { width: overrides?.width ?? spec.defaultWidth ?? 50 }
      : {}),
  };
}

export function buildDefaultCertificateElements(
  mode: 'custom' | 'template' = 'custom',
  titleText = 'Certificate of Achievement'
): CertificateElement[] {
  if (mode === 'template') {
    return [
      createDefaultCertificateElement('student_name', 'el_student_name', {
        x: 50,
        y: 50,
        width: 48,
        fontSize: 40,
      }),
      createDefaultCertificateElement('score', 'el_score', { x: 40, y: 63, fontSize: 18 }),
      createDefaultCertificateElement('percentage', 'el_percentage', { x: 60, y: 63, fontSize: 18 }),
      createDefaultCertificateElement('date', 'el_date', { x: 50, y: 71, fontSize: 15 }),
      createDefaultCertificateElement('certificate_id', 'el_cert_id', {
        x: 24,
        y: 85,
        fontSize: 13,
      }),
    ];
  }
  return [
    createDefaultCertificateElement('custom_text', 'el_heading', {
      x: 50,
      y: 22,
      fontSize: 36,
      bold: true,
      color: '#1E293B',
      text: titleText || 'Certificate of Achievement',
      width: 78,
    }),
    createDefaultCertificateElement('custom_text', 'el_sub', {
      x: 50,
      y: 31,
      fontSize: 16,
      bold: false,
      italic: true,
      color: '#475569',
      text: 'This certificate is proudly presented to',
      width: 72,
    }),
    createDefaultCertificateElement('student_name', 'el_student_name', {
      x: 50,
      y: 44,
      fontSize: 42,
      bold: true,
      color: '#9A6B21',
      width: 56,
    }),
    createDefaultCertificateElement('quiz_title', 'el_quiz_title', {
      x: 50,
      y: 55,
      fontSize: 20,
      bold: true,
      color: '#1E293B',
      width: 74,
    }),
    createDefaultCertificateElement('score', 'el_score', { x: 38, y: 64, fontSize: 17 }),
    createDefaultCertificateElement('percentage', 'el_percentage', { x: 62, y: 64, fontSize: 17 }),
    createDefaultCertificateElement('date', 'el_date', { x: 24, y: 82, fontSize: 14 }),
    createDefaultCertificateElement('certificate_id', 'el_cert_id', {
      x: 24,
      y: 87,
      fontSize: 13,
    }),
    createDefaultCertificateElement('organiser_name', 'el_organiser', {
      x: 76,
      y: 85,
      fontSize: 15,
    }),
  ];
}

export function sanitizeCertificateElements(raw: unknown): CertificateElement[] {
  if (!Array.isArray(raw)) return [];
  const validAligns: QuizTextAlign[] = ['left', 'center', 'right'];
  return raw
    .slice(0, 40)
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const src = item as Record<string, unknown>;
      const type = VALID_ELEMENT_TYPES.includes(src.type as CertificateElementType)
        ? (src.type as CertificateElementType)
        : 'custom_text';
      const spec =
        CERTIFICATE_ELEMENT_CATALOG.find((c) => c.type === type) || CERTIFICATE_ELEMENT_CATALOG[0];
      const align = validAligns.includes(src.align as QuizTextAlign)
        ? (src.align as QuizTextAlign)
        : 'center';
      const el: CertificateElement = {
        id:
          typeof src.id === 'string' && src.id.trim()
            ? src.id.trim().slice(0, 64)
            : `el_${idx}_${type}`,
        type,
        x: clampPct(src.x, 5, 95, spec.defaultX),
        y: clampPct(src.y, 5, 95, spec.defaultY),
        fontSize: clampNum(src.fontSize, 10, 72, spec.defaultFontSize),
        color: sanitizeHexColor(src.color, spec.defaultColor),
        bold: src.bold !== undefined ? Boolean(src.bold) : spec.defaultBold,
        italic: src.italic !== undefined ? Boolean(src.italic) : spec.defaultItalic,
        align,
      };
      if (typeof src.text === 'string') {
        el.text = src.text.slice(0, 400);
      } else if (type === 'custom_text') {
        el.text = spec.defaultText || 'Custom Text';
      }
      if (src.width !== undefined) {
        el.width = clampPct(src.width, 8, 92, spec.defaultWidth ?? 50);
      } else if (spec.defaultWidth !== undefined) {
        el.width = spec.defaultWidth;
      }
      return el;
    })
    .filter((el): el is CertificateElement => el !== null);
}

export function sanitizeCertificateTypeRule(raw: unknown): CertificateTypeRule {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kind = VALID_RULE_KINDS.includes(src.kind as CertificateTypeRuleKind)
    ? (src.kind as CertificateTypeRuleKind)
    : 'passed';
  const rule: CertificateTypeRule = { kind };
  if (kind === 'min_score') {
    const num = Number(src.value);
    rule.value = Number.isFinite(num) ? Math.max(0, Math.min(100000, Math.round(num * 100) / 100)) : 10;
  } else if (kind === 'min_percent') {
    rule.value = clampNum(src.value, 0, 100, 50);
  } else if (kind === 'top_n') {
    rule.value = clampNum(src.value, 1, 10000, 10);
  } else if (kind === 'field_match') {
    rule.fieldKey = typeof src.fieldKey === 'string' ? src.fieldKey.trim().slice(0, 64) : 'class';
    rule.fieldValue = typeof src.fieldValue === 'string' ? src.fieldValue.trim().slice(0, 160) : '';
  }
  return rule;
}

export function sanitizeCertificateTypes(raw: unknown): CertificateType[] {
  if (!Array.isArray(raw)) return [];
  const validDesignModes: CertificateTypeDesignMode[] = ['elements', 'template', 'custom'];
  return raw
    .slice(0, 20)
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const src = item as Record<string, unknown>;
      const designMode = validDesignModes.includes(src.designMode as CertificateTypeDesignMode)
        ? (src.designMode as CertificateTypeDesignMode)
        : 'elements';
      const templateUrl = sanitizeImageUrlField(src.templateUrl);
      const elements = sanitizeCertificateElements(src.elements);
      const namePos = src.namePos ? sanitizeCertificateNamePos(src.namePos as Partial<CertificateNamePosition>) : undefined;
      const design = src.design
        ? sanitizeCertificateDesign(src.design as Partial<CertificateDesign>)
        : undefined;
      return {
        id:
          typeof src.id === 'string' && src.id.trim()
            ? src.id.trim().slice(0, 64)
            : `ct_${idx + 1}`,
        name:
          typeof src.name === 'string' && src.name.trim()
            ? src.name.trim().slice(0, 120)
            : `Certificate Type ${idx + 1}`,
        designMode,
        ...(templateUrl ? { templateUrl } : {}),
        ...(namePos ? { namePos } : {}),
        elements: elements.length > 0 ? elements : buildDefaultCertificateElements(templateUrl ? 'template' : 'custom'),
        ...(design ? { design } : {}),
        rule: sanitizeCertificateTypeRule(src.rule),
      } satisfies CertificateType;
    })
    .filter((t): t is CertificateType => t !== null);
}

export interface CertificateRuleEvaluationInput {
  score: number;
  totalPoints: number;
  percentage: number;
  passed: boolean;
  rank: number;
  respondentDetails?: Record<string, string>;
  email?: string;
}

export function evaluateCertificateRule(
  rule: CertificateTypeRule,
  input: CertificateRuleEvaluationInput,
  formFields?: FormFieldDoc[]
): boolean {
  switch (rule.kind) {
    case 'everyone':
      return true;
    case 'passed':
      return Boolean(input.passed);
    case 'min_score': {
      const minScore = Number(rule.value ?? 0);
      return Number(input.score ?? 0) >= (Number.isFinite(minScore) ? minScore : 0);
    }
    case 'min_percent': {
      const minPct = Number(rule.value ?? 0);
      return Number(input.percentage ?? 0) >= (Number.isFinite(minPct) ? minPct : 0);
    }
    case 'top_n': {
      const topN = Math.max(1, Math.floor(Number(rule.value ?? 10) || 10));
      const rank = Number(input.rank ?? 0);
      return rank >= 1 && rank <= topN;
    }
    case 'field_match': {
      const targetKey = (rule.fieldKey || '').trim();
      const targetVal = (rule.fieldValue || '').trim().toLowerCase();
      if (!targetKey || !targetVal) return false;
      const details = input.respondentDetails || {};
      let actual: string | undefined = details[targetKey];
      if (actual === undefined) {
        const lowerKey = targetKey.toLowerCase();
        for (const [k, v] of Object.entries(details)) {
          if (k.toLowerCase() === lowerKey) {
            actual = v;
            break;
          }
        }
        if (actual === undefined && lowerKey === 'email') {
          actual = input.email;
        }
        if (actual === undefined && Array.isArray(formFields)) {
          const matchedField = formFields.find(
            (f) => f.key.toLowerCase() === lowerKey || f.label.toLowerCase() === lowerKey
          );
          if (matchedField) {
            actual = details[matchedField.key];
          }
        }
      }
      return String(actual || '').trim().toLowerCase() === targetVal;
    }
    default:
      return false;
  }
}

export function matchCertificateTypeForResponse(
  types: CertificateType[] | undefined,
  input: CertificateRuleEvaluationInput,
  formFields?: FormFieldDoc[]
): CertificateType | null {
  if (!Array.isArray(types) || types.length === 0) return null;
  for (const certType of types) {
    if (evaluateCertificateRule(certType.rule, input, formFields)) {
      return certType;
    }
  }
  return null;
}

export function describeCertificateRule(
  rule: CertificateTypeRule,
  formFields?: FormFieldDoc[]
): string {
  switch (rule.kind) {
    case 'everyone':
      return 'Everyone who submits';
    case 'passed':
      return 'Passed students only';
    case 'min_score':
      return `Score at least ${rule.value ?? 0}`;
    case 'min_percent':
      return `Percentage at least ${rule.value ?? 0}%`;
    case 'top_n':
      return `Top ${Math.max(1, Math.floor(Number(rule.value ?? 10) || 10))} by rank`;
    case 'field_match': {
      const key = (rule.fieldKey || '').trim();
      const fieldLabel =
        formFields?.find((f) => f.key === key)?.label || key || 'Field';
      const val = (rule.fieldValue || '').trim() || '—';
      return `${fieldLabel} = "${val}"`;
    }
    default:
      return 'Passed students only';
  }
}

export function assignCertificateTypesToResponses(
  quiz: Pick<
    QuizDoc,
    'certificateEnabled' | 'certificateTypes' | 'certificateRule'
  >,
  responses: Array<
    Pick<
      QuizResponseDoc,
      'id' | 'score' | 'totalPoints' | 'percentage' | 'passed' | 'rank' | 'respondentDetails' | 'email'
    >
  >,
  formFields?: FormFieldDoc[]
): Record<string, string> {
  const assignments: Record<string, string> = {};
  const allScores = responses.map((r) => Number(r.score ?? 0));

  for (const resp of responses) {
    if (!quiz.certificateEnabled) {
      assignments[resp.id] = '';
      continue;
    }
    const computedRank = allScores.filter((s) => s > Number(resp.score ?? 0)).length + 1;
    const types = quiz.certificateTypes;
    if (Array.isArray(types) && types.length > 0) {
      const matched = matchCertificateTypeForResponse(
        types,
        {
          score: Number(resp.score ?? 0),
          totalPoints: Number(resp.totalPoints ?? 0),
          percentage: Number(resp.percentage ?? 0),
          passed: Boolean(resp.passed),
          rank: computedRank,
          respondentDetails: resp.respondentDetails,
          email: resp.email,
        },
        formFields
      );
      assignments[resp.id] = matched ? matched.id : '';
    } else {
      assignments[resp.id] = '';
    }
  }
  return assignments;
}

export interface ResolvedResponseCertificatePlan {
  eligible: boolean;
  matchedType: CertificateType | null;
  typeName: string;
  design: CertificateDesign;
  templateUrl: string;
  namePos: CertificateNamePosition;
  elements: CertificateElement[];
  ruleSummary: string;
}

export function resolveResponseCertificatePlan(
  quiz: QuizDoc,
  input: {
    score: number;
    totalPoints: number;
    percentage: number;
    passed: boolean;
    rank: number;
    respondentDetails?: Record<string, string>;
    email?: string;
    certificateTypeId?: string;
    pendingGrading?: boolean;
  },
  formFields?: FormFieldDoc[]
): ResolvedResponseCertificatePlan {
  const baseDesign = sanitizeCertificateDesign(
    quiz.certificateDesign || DEFAULT_CERTIFICATE_DESIGN
  );
  const baseTemplateUrl = (
    quiz.certificateTemplateUrl ||
    (baseDesign.designMode === 'template' ? baseDesign.templateImageUrl : '') ||
    ''
  ).trim();
  const baseNamePos = sanitizeCertificateNamePos(quiz.certificateNamePos);
  const baseElements = sanitizeCertificateElements(quiz.certificateElements);

  if (!quiz.certificateEnabled) {
    return {
      eligible: false,
      matchedType: null,
      typeName: '',
      design: baseDesign,
      templateUrl: baseTemplateUrl,
      namePos: baseNamePos,
      elements: baseElements,
      ruleSummary: 'Certificates disabled',
    };
  }

  const types = Array.isArray(quiz.certificateTypes) ? quiz.certificateTypes : [];
  if (types.length > 0) {
    const byId = input.certificateTypeId
      ? types.find((t) => t.id === input.certificateTypeId) || null
      : null;
    const matched =
      byId ||
      matchCertificateTypeForResponse(
        types,
        {
          score: input.score,
          totalPoints: input.totalPoints,
          percentage: input.percentage,
          passed: input.passed,
          rank: input.rank,
          respondentDetails: input.respondentDetails,
          email: input.email,
        },
        formFields
      );

    if (!matched) {
      return {
        eligible: false,
        matchedType: null,
        typeName: '',
        design: baseDesign,
        templateUrl: baseTemplateUrl,
        namePos: baseNamePos,
        elements: baseElements,
        ruleSummary: 'Does not match any certificate rule',
      };
    }

    const typeDesign = matched.design
      ? sanitizeCertificateDesign({
          ...baseDesign,
          ...matched.design,
          organiserName: matched.design.organiserName || baseDesign.organiserName,
          signatureUrl: matched.design.signatureUrl || baseDesign.signatureUrl,
          logoUrl: matched.design.logoUrl || baseDesign.logoUrl,
        })
      : baseDesign;
    const typeTemplateUrl =
      matched.designMode === 'template'
        ? (matched.templateUrl || baseTemplateUrl).trim()
        : '';
    const typeNamePos = matched.namePos
      ? sanitizeCertificateNamePos(matched.namePos)
      : baseNamePos;
    const typeElements =
      matched.elements && matched.elements.length > 0
        ? sanitizeCertificateElements(matched.elements)
        : baseElements;

    return {
      eligible: true,
      matchedType: matched,
      typeName: matched.name,
      design: typeDesign,
      templateUrl: typeTemplateUrl,
      namePos: typeNamePos,
      elements: typeElements,
      ruleSummary: describeCertificateRule(matched.rule, formFields),
    };
  }

  // Fallback to legacy single rule + optional certificateElements
  const legacyRule = quiz.certificateRule || 'passed';
  const eligible =
    legacyRule === 'everyone' || (!input.pendingGrading && Boolean(input.passed));
  return {
    eligible,
    matchedType: null,
    typeName: baseDesign.titleText || 'Certificate',
    design: baseDesign,
    templateUrl: baseTemplateUrl,
    namePos: baseNamePos,
    elements: baseElements,
    ruleSummary:
      legacyRule === 'everyone' ? 'Everyone who submits' : 'Only passed students',
  };
}

export function generateCertificateId(quizId: string, responseId: string): string {
  const cleanResp = (responseId || '').trim();
  if (!cleanResp || cleanResp === 'preview') {
    return 'QL-PREVIEW-01';
  }
  const input = `${quizId}:${cleanResp}`;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i * 31), 0x85ebca6b) >>> 0;
  }

  let part1 = '';
  let part2 = '';
  let a = h1;
  let b = h2;
  for (let i = 0; i < 4; i += 1) {
    part1 += alphabet[a % alphabet.length];
    a = Math.floor(a / alphabet.length) || ((h1 >>> (i + 3)) + i * 7);
    part2 += alphabet[b % alphabet.length];
    b = Math.floor(b / alphabet.length) || ((h2 >>> (i + 5)) + i * 11);
  }
  return `QL-${part1}-${part2}`;
}

export function formatCertificateDate(date: Date | null | undefined): string {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function extractStudentCertificateName(
  respondentDetails?: Record<string, string>,
  email?: string,
  formFields?: FormFieldDoc[]
): string {
  const details = respondentDetails || {};
  const direct = (details.full_name || '').trim();
  if (direct) return direct;

  if (Array.isArray(formFields)) {
    const nameField = formFields.find(
      (f) =>
        f.enabled &&
        f.type === 'text' &&
        (/name/i.test(f.key) || /name/i.test(f.label)) &&
        Boolean((details[f.key] || '').trim())
    );
    if (nameField) {
      return (details[nameField.key] || '').trim();
    }
  }

  const emailCandidate = (email || details.email || '').trim();
  if (emailCandidate) {
    const local = emailCandidate.split('@')[0]?.trim();
    return local || emailCandidate;
  }

  return 'Participant';
}

export function resolveCertificatePlaceholders(
  template: string,
  data: CertificateData
): string {
  return (template || '')
    .replace(/\{name\}/gi, data.studentName)
    .replace(/\{quiz\}/gi, data.quizTitle)
    .replace(/\{score\}/gi, data.scoreText)
    .replace(/\{percent\}/gi, data.percentText)
    .replace(/\{rank\}/gi, data.rankText || '#1')
    .replace(/\{date\}/gi, data.dateText)
    .replace(/\{certId\}|\{id\}/gi, data.certificateId)
    .replace(/\{organiser\}/gi, data.organiserName || '');
}

export function resolveCertificateElementDisplayText(
  el: CertificateElement,
  data: CertificateData,
  design: CertificateDesign,
  isBuilderPreview = false
): string {
  switch (el.type) {
    case 'student_name':
      return data.studentName || 'Participant';
    case 'quiz_title':
      return data.quizTitle || 'Quiz';
    case 'score':
      return data.isPendingGrading ? 'Submitted' : `Score: ${data.scoreText}`;
    case 'percentage':
      return data.isPendingGrading ? 'Recorded' : data.percentText;
    case 'rank':
      if (data.isPendingGrading) return 'Rank pending';
      return data.rankText
        ? data.rankText.startsWith('#')
          ? `Rank ${data.rankText}`
          : `Rank #${data.rankText}`
        : 'Rank #1';
    case 'date':
      return data.dateText;
    case 'certificate_id':
      return `ID: ${data.certificateId}`;
    case 'organiser_name': {
      const explicit = (el.text || '').trim();
      const org = (design.organiserName || data.organiserName || '').trim();
      if (explicit) return explicit;
      if (org) return org;
      return isBuilderPreview ? 'Organiser Name' : '';
    }
    case 'custom_text':
      return resolveCertificatePlaceholders(el.text ?? '', {
        ...data,
        organiserName: data.organiserName || design.organiserName,
      });
    case 'logo':
    case 'signature':
      return '';
    default:
      return '';
  }
}

function loadCorsSafeImage(
  rawUrl: string
): Promise<{ img: HTMLImageElement | null; blockedByCors: boolean }> {
  const normalized = normalizeImageUrl(rawUrl);
  if (!normalized || !isSafeImageSource(normalized)) {
    return Promise.resolve({ img: null, blockedByCors: false });
  }

  return new Promise((resolve) => {
    const img = new Image();
    const isDataUrl = normalized.startsWith('data:image/');
    if (!isDataUrl) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve({ img, blockedByCors: false });
    img.onerror = () => {
      resolve({ img: null, blockedByCors: !isDataUrl });
    };
    img.src = normalized;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number
) {
  const iw = img.naturalWidth || img.width || targetW;
  const ih = img.naturalHeight || img.height || targetH;
  const scale = Math.max(targetW / iw, targetH / ih);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const dx = (targetW - drawW) / 2;
  const dy = (targetH - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

let measureCanvasCtx: CanvasRenderingContext2D | null = null;

export function fitCertificateTextFontSize(
  text: string,
  fontCss: string,
  maxFontSize: number,
  maxWidthPx: number,
  minFontSize = 12,
  weight = 700,
  italic = false
): number {
  const clean = (text || '').trim() || 'Participant';
  const hi = Math.max(minFontSize, Math.round(maxFontSize));
  const safeMaxW = Math.max(80, maxWidthPx);

  if (typeof document !== 'undefined') {
    if (!measureCanvasCtx) {
      const c = document.createElement('canvas');
      measureCanvasCtx = c.getContext('2d');
    }
    if (measureCanvasCtx) {
      for (let size = hi; size >= minFontSize; size -= 1) {
        measureCanvasCtx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${fontCss}`;
        if (measureCanvasCtx.measureText(clean).width <= safeMaxW) {
          return size;
        }
      }
      return minFontSize;
    }
  }

  // Deterministic fallback when DOM canvas is unavailable (e.g., SSR/unit test)
  for (let size = hi; size >= minFontSize; size -= 1) {
    const estWidth = clean.length * size * 0.56;
    if (estWidth <= safeMaxW) {
      return size;
    }
  }
  return minFontSize;
}

export function detectHorizontalLineInImageData(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): { found: boolean; pos: CertificateNamePosition } {
  if (width < 40 || height < 40 || pixels.length < width * height * 4) {
    return { found: false, pos: { ...DEFAULT_CERTIFICATE_NAME_POS } };
  }

  const xMin = Math.floor(width * 0.08);
  const xMax = Math.ceil(width * 0.92);
  const yMin = Math.max(12, Math.floor(height * 0.28));
  const yMax = Math.min(height - 12, Math.ceil(height * 0.86));

  const lumAt = (x: number, y: number): number => {
    const idx = (y * width + x) * 4;
    return 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
  };

  const colorAt = (x: number, y: number): [number, number, number] => {
    const idx = (y * width + x) * 4;
    return [pixels[idx], pixels[idx + 1], pixels[idx + 2]];
  };

  const isStrokePixel = (x: number, y: number): { hit: boolean; strength: number } => {
    const idx = (y * width + x) * 4;
    if (pixels[idx + 3] < 40) return { hit: false, strength: 0 };

    const [r, g, b] = [pixels[idx], pixels[idx + 1], pixels[idx + 2]];
    const [ar, ag, ab] = colorAt(x, Math.max(0, y - 5));
    const [br, bg, bb] = colorAt(x, Math.min(height - 1, y + 5));

    // Surrounding above and below should be reasonably consistent background
    const bgDiff = Math.hypot(ar - br, ag - bg, ab - bb);
    if (bgDiff > 55) return { hit: false, strength: 0 };

    const bgR = (ar + br) * 0.5;
    const bgG = (ag + bg) * 0.5;
    const bgB = (ab + bb) * 0.5;
    const delta = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (delta < 36) return { hit: false, strength: 0 };

    const curLum = 0.299 * r + 0.587 * g + 0.114 * b;
    const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
    const isDarker = curLum < bgLum - 20;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const isColoured = maxC - minC > 28;
    const isLightOnDark = bgLum < 95 && curLum > bgLum + 35;

    if (!isDarker && !isColoured && !isLightOnDark) {
      return { hit: false, strength: 0 };
    }
    return { hit: true, strength: delta };
  };

  interface RowCandidate {
    y: number;
    startX: number;
    endX: number;
    runW: number;
    fillRatio: number;
    avgStrength: number;
  }

  const rowCandidates: RowCandidate[] = [];
  const minRunW = Math.max(32, Math.round(width * 0.18));
  const maxRunW = Math.round(width * 0.82);

  for (let y = yMin; y <= yMax; y += 1) {
    let runStart = -1;
    let lastHitX = -1;
    let gap = 0;
    let hits = 0;
    let strengthSum = 0;

    const flushRun = () => {
      if (runStart < 0 || lastHitX < runStart) return;
      const runW = lastHitX - runStart + 1;
      const fillRatio = hits / runW;
      if (runW >= minRunW && runW <= maxRunW && fillRatio >= 0.78) {
        rowCandidates.push({
          y,
          startX: runStart,
          endX: lastHitX,
          runW,
          fillRatio,
          avgStrength: strengthSum / Math.max(1, hits),
        });
      }
    };

    for (let x = xMin; x <= xMax; x += 1) {
      const res = isStrokePixel(x, y);
      if (res.hit) {
        if (runStart < 0) {
          runStart = x;
          hits = 1;
          strengthSum = res.strength;
        } else {
          hits += 1;
          strengthSum += res.strength;
        }
        lastHitX = x;
        gap = 0;
      } else if (runStart >= 0) {
        gap += 1;
        if (gap > 2) {
          flushRun();
          runStart = -1;
          lastHitX = -1;
          gap = 0;
          hits = 0;
          strengthSum = 0;
        }
      }
    }
    flushRun();
  }

  if (rowCandidates.length === 0) {
    return { found: false, pos: { ...DEFAULT_CERTIFICATE_NAME_POS } };
  }

  // Group adjacent rows representing the same stroke
  interface LineGroup {
    topY: number;
    bottomY: number;
    startX: number;
    endX: number;
    avgStrength: number;
    fillRatio: number;
  }

  const groups: LineGroup[] = [];
  for (const rc of rowCandidates) {
    const existing = groups.find(
      (g) =>
        rc.y - g.bottomY <= 2 &&
        Math.min(rc.endX, g.endX) - Math.max(rc.startX, g.startX) >= Math.min(rc.runW, g.endX - g.startX) * 0.65
    );
    if (existing) {
      existing.bottomY = rc.y;
      existing.startX = Math.round((existing.startX + rc.startX) / 2);
      existing.endX = Math.round((existing.endX + rc.endX) / 2);
      existing.avgStrength = Math.max(existing.avgStrength, rc.avgStrength);
      existing.fillRatio = Math.max(existing.fillRatio, rc.fillRatio);
    } else {
      groups.push({
        topY: rc.y,
        bottomY: rc.y,
        startX: rc.startX,
        endX: rc.endX,
        avgStrength: rc.avgStrength,
        fillRatio: rc.fillRatio,
      });
    }
  }

  let bestScore = -Infinity;
  let bestGroup: LineGroup | null = null;

  for (const g of groups) {
    const thickness = g.bottomY - g.topY + 1;
    // Reject thick bars/banners (> 12px tall at normalized height)
    if (thickness > Math.max(12, Math.round(height * 0.022))) continue;

    const spanW = g.endX - g.startX + 1;
    const widthPct = (spanW / width) * 100;
    const centerX = (g.startX + g.endX) / 2;
    const centerXPct = (centerX / width) * 100;
    const topYPct = (g.topY / height) * 100;

    // Verify clean space immediately above the line (4..14px above) so text baselines aren't picked
    const clearTop = Math.max(0, g.topY - Math.max(10, Math.round(height * 0.022)));
    const clearBottom = Math.max(0, g.topY - 3);
    let sampleTotal = 0;
    let clearNoise = 0;
    const stepX = Math.max(2, Math.floor(spanW / 40));
    for (let sy = clearTop; sy <= clearBottom; sy += 2) {
      for (let sx = g.startX + 4; sx <= g.endX - 4; sx += stepX) {
        sampleTotal += 1;
        const lumDiff = Math.abs(lumAt(sx, sy) - lumAt(sx, Math.max(0, clearTop - 2)));
        if (lumDiff > 32) {
          clearNoise += 1;
        }
      }
    }
    const clearNoiseRatio = sampleTotal > 0 ? clearNoise / sampleTotal : 0;
    if (clearNoiseRatio > 0.35) continue;

    // Scoring: prefer clear space above, centered or wide middle-lower strokes
    const widthScore = Math.min(widthPct, 65) * 1.1;
    const centerBonus = Math.max(0, 35 - Math.abs(centerXPct - 50) * 1.15);
    const verticalScore =
      topYPct >= 38 && topYPct <= 72
        ? 30
        : topYPct >= 30 && topYPct <= 80
        ? 16
        : 4;
    const contrastScore = Math.min(35, g.avgStrength * 0.32);
    const cleanBonus = (1 - clearNoiseRatio) * 25;
    const fillBonus = g.fillRatio * 20;

    const score = widthScore + centerBonus + verticalScore + contrastScore + cleanBonus + fillBonus;
    if (score > bestScore) {
      bestScore = score;
      bestGroup = g;
    }
  }

  if (!bestGroup) {
    return { found: false, pos: { ...DEFAULT_CERTIFICATE_NAME_POS } };
  }

  const detectedCenterX = (((bestGroup.startX + bestGroup.endX) / 2) / width) * 100;
  const detectedTopY = (bestGroup.topY / height) * 100;
  const detectedWidth = ((bestGroup.endX - bestGroup.startX + 1) / width) * 100;

  // Position name just above the detected stroke
  return {
    found: true,
    pos: sanitizeCertificateNamePos({
      x: detectedCenterX,
      y: Math.max(8, detectedTopY - 1.2),
      width: detectedWidth,
    }),
  };
}

export async function detectCertificateNameLine(imageSrc: string): Promise<{
  found: boolean;
  pos: CertificateNamePosition;
  reason?: 'cors' | 'invalid' | 'not_found';
}> {
  const { img, blockedByCors } = await loadCorsSafeImage(imageSrc);
  if (!img) {
    return {
      found: false,
      pos: { ...DEFAULT_CERTIFICATE_NAME_POS },
      reason: blockedByCors ? 'cors' : 'invalid',
    };
  }

  const natW = img.naturalWidth || img.width || 800;
  const natH = img.naturalHeight || img.height || 566;
  const targetW = Math.min(800, natW);
  const targetH = Math.max(40, Math.round((natH / natW) * targetW));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { found: false, pos: { ...DEFAULT_CERTIFICATE_NAME_POS }, reason: 'invalid' };
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);

  try {
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const result = detectHorizontalLineInImageData(imgData.data, targetW, targetH);
    if (!result.found) {
      return { found: false, pos: result.pos, reason: 'not_found' };
    }
    return { found: true, pos: result.pos };
  } catch {
    return {
      found: false,
      pos: { ...DEFAULT_CERTIFICATE_NAME_POS },
      reason: 'cors',
    };
  }
}

export async function renderCertificateToCanvas(
  designInput: CertificateDesign,
  data: CertificateData,
  scale = 2,
  options?: {
    templateUrl?: string;
    namePos?: CertificateNamePosition;
    elements?: CertificateElement[];
  }
): Promise<{ canvas: HTMLCanvasElement; skippedExternalImages: string[] }> {
  const design = sanitizeCertificateDesign(designInput);
  const effectiveTemplateUrl = (
    options?.templateUrl ||
    (design.designMode === 'template' ? design.templateImageUrl : '') ||
    ''
  ).trim();
  const isTemplateMode = Boolean(effectiveTemplateUrl);
  const namePos = sanitizeCertificateNamePos(
    options?.namePos || {
      x: design.namePosition.x,
      y: design.namePosition.y,
      width: DEFAULT_CERTIFICATE_NAME_POS.width,
    }
  );
  const customElements =
    Array.isArray(options?.elements) && options.elements.length > 0
      ? sanitizeCertificateElements(options.elements)
      : [];
  const hasCustomElements = customElements.length > 0;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with available fonts
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(CERT_WIDTH * scale);
  canvas.height = Math.round(CERT_HEIGHT * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.save();
  ctx.scale(scale, scale);

  const skippedExternalImages: string[] = [];

  const needsLogo =
    Boolean(design.logoUrl) &&
    ((!isTemplateMode && !hasCustomElements) ||
      customElements.some((el) => el.type === 'logo'));
  const needsSignature =
    Boolean(design.signatureUrl) &&
    (!hasCustomElements || customElements.some((el) => el.type === 'signature'));

  const [templateRes, bgRes, logoRes, sigRes] = await Promise.all([
    isTemplateMode
      ? loadCorsSafeImage(effectiveTemplateUrl)
      : Promise.resolve({ img: null, blockedByCors: false }),
    !isTemplateMode && design.backgroundType === 'image' && design.backgroundImageUrl
      ? loadCorsSafeImage(design.backgroundImageUrl)
      : Promise.resolve({ img: null, blockedByCors: false }),
    needsLogo
      ? loadCorsSafeImage(design.logoUrl)
      : Promise.resolve({ img: null, blockedByCors: false }),
    needsSignature
      ? loadCorsSafeImage(design.signatureUrl)
      : Promise.resolve({ img: null, blockedByCors: false }),
  ]);

  if (templateRes.blockedByCors) skippedExternalImages.push('Template image');
  if (bgRes.blockedByCors) skippedExternalImages.push('Background image');
  if (logoRes.blockedByCors) skippedExternalImages.push('Logo image');
  if (sigRes.blockedByCors) skippedExternalImages.push('Signature image');

  const fontCss = resolveFontFamilyCss(design.fontFamily);
  const align = design.textAlign || 'center';

  // 1. Background
  if (isTemplateMode) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
    if (templateRes.img) {
      drawCoverImage(ctx, templateRes.img, CERT_WIDTH, CERT_HEIGHT);
    }
  } else {
    if (design.backgroundType === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, CERT_WIDTH, CERT_HEIGHT);
      grad.addColorStop(0, design.gradientStartColor);
      grad.addColorStop(1, design.gradientEndColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
    } else if (design.backgroundType === 'image' && bgRes.img) {
      drawCoverImage(ctx, bgRes.img, CERT_WIDTH, CERT_HEIGHT);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
    } else {
      ctx.fillStyle = design.backgroundColor;
      ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
    }

    // 2. Border & Corner style
    if (design.borderWidth > 0) {
      const bw = design.borderWidth;
      const pad = 20 + bw / 2;
      const w = CERT_WIDTH - pad * 2;
      const h = CERT_HEIGHT - pad * 2;
      const radius =
        design.cornerStyle === 'rounded'
          ? 24
          : design.cornerStyle === 'ornate'
          ? 12
          : 0;

      ctx.strokeStyle = design.borderColor;
      ctx.lineWidth = bw;
      drawRoundedRectPath(ctx, pad, pad, w, h, radius);
      ctx.stroke();

      if (design.cornerStyle === 'ornate') {
        const innerPad = pad + bw / 2 + 10;
        ctx.strokeStyle = design.accentColor;
        ctx.lineWidth = 1.75;
        drawRoundedRectPath(
          ctx,
          innerPad,
          innerPad,
          CERT_WIDTH - innerPad * 2,
          CERT_HEIGHT - innerPad * 2,
          6
        );
        ctx.stroke();

        // Corner accent squares
        const cornerSize = 14;
        ctx.fillStyle = design.borderColor;
        const corners = [
          [innerPad - 4, innerPad - 4],
          [CERT_WIDTH - innerPad - cornerSize + 4, innerPad - 4],
          [innerPad - 4, CERT_HEIGHT - innerPad - cornerSize + 4],
          [
            CERT_WIDTH - innerPad - cornerSize + 4,
            CERT_HEIGHT - innerPad - cornerSize + 4,
          ],
        ];
        for (const [cx, cy] of corners) {
          ctx.fillRect(cx, cy, cornerSize, cornerSize);
        }
      }
    }
  }

  if (hasCustomElements) {
    // Render element-picker layout
    for (const el of customElements) {
      const cx = (el.x / 100) * CERT_WIDTH;
      const cy = (el.y / 100) * CERT_HEIGHT;

      if (el.type === 'logo') {
        if (logoRes.img) {
          const maxW = Math.max(60, ((el.width ?? 16) / 100) * CERT_WIDTH);
          const maxH = 88;
          const iw = logoRes.img.naturalWidth || 100;
          const ih = logoRes.img.naturalHeight || 100;
          const ratio = Math.min(maxW / iw, maxH / ih);
          const lw = iw * ratio;
          const lh = ih * ratio;
          const lx =
            el.align === 'left'
              ? cx
              : el.align === 'right'
              ? cx - lw
              : cx - lw / 2;
          ctx.drawImage(logoRes.img, lx, cy - lh / 2, lw, lh);
        }
        continue;
      }

      if (el.type === 'signature') {
        const boxW = Math.max(80, ((el.width ?? 18) / 100) * CERT_WIDTH);
        if (sigRes.img) {
          const maxH = 64;
          const iw = sigRes.img.naturalWidth || 160;
          const ih = sigRes.img.naturalHeight || 54;
          const ratio = Math.min(boxW / iw, maxH / ih);
          const sw = iw * ratio;
          const sh = ih * ratio;
          const sx =
            el.align === 'left'
              ? cx
              : el.align === 'right'
              ? cx - sw
              : cx - sw / 2;
          ctx.drawImage(sigRes.img, sx, cy - sh / 2, sw, sh);
        }
        continue;
      }

      if (el.type === 'student_name') {
        const maxNamePx = Math.max(80, ((el.width ?? 54) / 100) * CERT_WIDTH * 0.94);
        const weight = el.bold ? 700 : 500;
        const fittedNameSize = fitCertificateTextFontSize(
          data.studentName,
          fontCss,
          el.fontSize,
          maxNamePx,
          12,
          weight,
          el.italic
        );
        ctx.textAlign = el.align;
        ctx.textBaseline = 'middle';
        ctx.fillStyle = el.color;
        ctx.font = `${el.italic ? 'italic ' : ''}${weight} ${fittedNameSize}px ${fontCss}`;
        ctx.fillText(data.studentName, cx, cy, maxNamePx);
        continue;
      }

      const displayText = resolveCertificateElementDisplayText(el, data, design, false).trim();
      if (!displayText) continue;

      const weight = el.bold ? 700 : 400;
      const elFont =
        el.type === 'certificate_id'
          ? `${el.italic ? 'italic ' : ''}${weight} ${el.fontSize}px "JetBrains Mono", ui-monospace, monospace`
          : `${el.italic ? 'italic ' : ''}${weight} ${el.fontSize}px ${fontCss}`;

      ctx.font = elFont;
      ctx.fillStyle = el.color;
      ctx.textAlign = el.align;
      ctx.textBaseline = 'middle';

      const maxBlockW = Math.max(120, ((el.width ?? 76) / 100) * CERT_WIDTH);
      const lines = wrapTextLines(ctx, displayText, maxBlockW).slice(0, 6);
      const lineH = el.fontSize * 1.32;
      const startY = cy - ((lines.length - 1) * lineH) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, cx, startY + idx * lineH, maxBlockW);
      });
    }

    ctx.restore();
    return { canvas, skippedExternalImages };
  }

  // Helper to get X coordinate respecting alignment within the centered block
  const blockMaxWidth = CERT_WIDTH * 0.8;
  const getAlignedX = (posXPercent: number, blockWidth = blockMaxWidth): number => {
    const center = (posXPercent / 100) * CERT_WIDTH;
    if (align === 'left') return Math.max(56, center - blockWidth / 2);
    if (align === 'right') return Math.min(CERT_WIDTH - 56, center + blockWidth / 2);
    return center;
  };

  if (!isTemplateMode) {
    // Logo (top-center or aligned above title)
    if (logoRes.img) {
      const maxLogoH = 68;
      const maxLogoW = 180;
      const iw = logoRes.img.naturalWidth || 100;
      const ih = logoRes.img.naturalHeight || 100;
      const ratio = Math.min(maxLogoW / iw, maxLogoH / ih);
      const lw = iw * ratio;
      const lh = ih * ratio;
      const lx =
        align === 'left'
          ? 72
          : align === 'right'
          ? CERT_WIDTH - 72 - lw
          : (CERT_WIDTH - lw) / 2;
      const ly = Math.max(46, (design.titlePosition.y / 100) * CERT_HEIGHT - lh - 46);
      ctx.drawImage(logoRes.img, lx, ly, lw, lh);
    }

    // Title & Subtitle
    const titleX = getAlignedX(design.titlePosition.x);
    const titleY = (design.titlePosition.y / 100) * CERT_HEIGHT;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    const resolvedTitle = resolveCertificatePlaceholders(design.titleText, data).trim();
    if (resolvedTitle) {
      ctx.fillStyle = design.textColor;
      ctx.font = `700 ${design.titleSize}px ${fontCss}`;
      const titleLines = wrapTextLines(ctx, resolvedTitle, blockMaxWidth);
      const lineH = design.titleSize * 1.18;
      const startY = titleY - ((titleLines.length - 1) * lineH) / 2;
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, titleX, startY + idx * lineH);
      });
    }

    const resolvedSubtitle = resolveCertificatePlaceholders(design.subtitleText, data).trim();
    if (resolvedSubtitle) {
      ctx.fillStyle = design.textColor;
      ctx.globalAlpha = 0.78;
      ctx.font = `500 ${design.subtitleSize}px ${fontCss}`;
      ctx.fillText(
        resolvedSubtitle,
        titleX,
        titleY + design.titleSize * 0.8 + design.subtitleSize * 0.55
      );
      ctx.globalAlpha = 1;
    }

    // Student Name
    const nameX = getAlignedX(design.namePosition.x);
    const nameY = (design.namePosition.y / 100) * CERT_HEIGHT;
    ctx.fillStyle = design.accentColor;
    ctx.font = `700 ${design.nameSize}px ${fontCss}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(data.studentName, nameX, nameY, blockMaxWidth);

    // Subtle divider under name
    const measuredNameW = Math.min(blockMaxWidth * 0.75, Math.max(220, ctx.measureText(data.studentName).width + 48));
    const lineStartX =
      align === 'left'
        ? nameX
        : align === 'right'
        ? nameX - measuredNameW
        : nameX - measuredNameW / 2;
    ctx.strokeStyle = design.borderColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lineStartX, nameY + design.nameSize * 0.65);
    ctx.lineTo(lineStartX + measuredNameW, nameY + design.nameSize * 0.65);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Body text
    const resolvedBody = resolveCertificatePlaceholders(design.bodyText, data).trim();
    if (resolvedBody) {
      ctx.fillStyle = design.textColor;
      ctx.globalAlpha = 0.9;
      ctx.font = `400 ${design.bodySize}px ${fontCss}`;
      const bodyLines = wrapTextLines(ctx, resolvedBody, blockMaxWidth * 0.9);
      const bodyLineH = design.bodySize * 1.45;
      const bodyStartY = Math.max(
        nameY + design.nameSize * 0.95 + 22,
        (design.scorePosition.y / 100) * CERT_HEIGHT - ((bodyLines.length - 1) * bodyLineH) / 2
      );
      bodyLines.slice(0, 5).forEach((line, idx) => {
        ctx.fillText(line, getAlignedX(design.scorePosition.x, blockMaxWidth * 0.9), bodyStartY + idx * bodyLineH);
      });
      ctx.globalAlpha = 1;
    }

    // Certificate ID & Date
    const idX = (design.idPosition.x / 100) * CERT_WIDTH;
    const idY = (design.idPosition.y / 100) * CERT_HEIGHT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = design.textColor;
    ctx.globalAlpha = 0.72;
    ctx.font = `600 13px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(`Certificate ID: ${data.certificateId}`, idX, idY - 10);
    ctx.font = `400 13px ${fontCss}`;
    ctx.fillText(`Issued ${data.dateText}`, idX, idY + 12);
    ctx.globalAlpha = 1;
  } else {
    // TEMPLATE MODE: Print student name (auto-fitted inside line width), score/percent, date, and certificate ID over uploaded template
    const maxNamePx = Math.max(80, (namePos.width / 100) * CERT_WIDTH * 0.94);
    const fittedNameSize = fitCertificateTextFontSize(
      data.studentName,
      fontCss,
      design.nameSize,
      maxNamePx,
      12,
      700
    );

    // 1. Student Name centered just above detected/manual line
    const nameX = (namePos.x / 100) * CERT_WIDTH;
    const nameY = (namePos.y / 100) * CERT_HEIGHT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = design.nameColor || '#0F172A';
    ctx.font = `700 ${fittedNameSize}px ${fontCss}`;
    ctx.fillText(data.studentName, nameX, nameY, maxNamePx);

    // 2. Score & Percentage
    ctx.textBaseline = 'middle';
    const scoreX = (design.scorePosition.x / 100) * CERT_WIDTH;
    const scoreY = (design.scorePosition.y / 100) * CERT_HEIGHT;
    ctx.textAlign = 'center';
    ctx.fillStyle = design.textColor || '#1E293B';
    ctx.font = `600 ${Math.max(13, design.bodySize)}px ${fontCss}`;
    const scoreLabel = data.isPendingGrading
      ? `${data.quizTitle} · Submitted`
      : `Score: ${data.scoreText} (${data.percentText})`;
    ctx.fillText(scoreLabel, scoreX, scoreY, CERT_WIDTH * 0.78);

    // 3. Date
    const datePos = design.datePosition || { x: 50, y: 71 };
    const dateX = (datePos.x / 100) * CERT_WIDTH;
    const dateY = (datePos.y / 100) * CERT_HEIGHT;
    ctx.textAlign = 'center';
    ctx.fillStyle = design.textColor || '#1E293B';
    ctx.font = `500 ${Math.max(12, design.bodySize - 2)}px ${fontCss}`;
    ctx.fillText(`Date: ${data.dateText}`, dateX, dateY, CERT_WIDTH * 0.5);

    // 4. Certificate ID
    const idX = (design.idPosition.x / 100) * CERT_WIDTH;
    const idY = (design.idPosition.y / 100) * CERT_HEIGHT;
    ctx.textAlign = 'center';
    ctx.fillStyle = design.textColor || '#1E293B';
    ctx.font = `600 13px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(`ID: ${data.certificateId}`, idX, idY, CERT_WIDTH * 0.45);
  }

  // Signature & Organiser Name (both custom and template mode when provided)
  if (sigRes.img || design.organiserName.trim()) {
    const sigX = (design.signaturePosition.x / 100) * CERT_WIDTH;
    const sigY = (design.signaturePosition.y / 100) * CERT_HEIGHT;

    if (sigRes.img) {
      const maxSigW = 160;
      const maxSigH = 54;
      const iw = sigRes.img.naturalWidth || 160;
      const ih = sigRes.img.naturalHeight || 54;
      const ratio = Math.min(maxSigW / iw, maxSigH / ih);
      const sw = iw * ratio;
      const sh = ih * ratio;
      ctx.drawImage(sigRes.img, sigX - sw / 2, sigY - sh - 6, sw, sh);
    }

    ctx.strokeStyle = design.textColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(sigX - 90, sigY);
    ctx.lineTo(sigX + 90, sigY);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (design.organiserName.trim()) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = design.textColor;
      ctx.font = `600 15px ${fontCss}`;
      ctx.fillText(design.organiserName.trim(), sigX, sigY + 8, 240);
    }
  }

  ctx.restore();
  return { canvas, skippedExternalImages };
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.94): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Could not encode certificate image for PDF.'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      'image/jpeg',
      quality
    );
  });
}

export async function buildA4LandscapePdfBytesFromCanvas(
  canvas: HTMLCanvasElement
): Promise<Uint8Array> {
  const jpegBytes = await canvasToJpegBytes(canvas, 0.94);
  const encoder = new TextEncoder();

  // Exact ISO A4 Landscape dimensions in PDF points (297mm x 210mm)
  const pageW = '841.89';
  const pageH = '595.28';
  const contentStreamStr = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentStreamBytes = encoder.encode(contentStreamStr);

  const chunks: Uint8Array[] = [];
  let offset = 0;
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (str: string) => pushBytes(encoder.encode(str));

  // Binary header marker
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const objOffsets: number[] = [0];

  // 1: Catalog
  objOffsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  objOffsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  objOffsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject
  objOffsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content Stream
  objOffsets.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentStreamBytes.length} >>\nstream\n`);
  pushBytes(contentStreamBytes);
  pushStr('\nendstream\nendobj\n');

  // Cross-reference table
  const xrefOffset = offset;
  pushStr(`xref\n0 ${objOffsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < objOffsets.length; i += 1) {
    pushStr(`${String(objOffsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${objOffsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }

  return out;
}

export async function buildA4LandscapePdfFromCanvas(
  canvas: HTMLCanvasElement
): Promise<Blob> {
  const bytes = await buildA4LandscapePdfBytesFromCanvas(canvas);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export async function buildCertificatePdfBytes(
  design: CertificateDesign,
  data: CertificateData,
  options?: {
    templateUrl?: string;
    namePos?: CertificateNamePosition;
    elements?: CertificateElement[];
  }
): Promise<{ pdfBytes: Uint8Array; skippedExternalImages: string[] }> {
  const { canvas, skippedExternalImages } = await renderCertificateToCanvas(
    design,
    data,
    2,
    options
  );
  const pdfBytes = await buildA4LandscapePdfBytesFromCanvas(canvas);
  return { pdfBytes, skippedExternalImages };
}

export async function downloadCertificatePdf(
  design: CertificateDesign,
  data: CertificateData,
  fileBaseName?: string,
  options?: {
    templateUrl?: string;
    namePos?: CertificateNamePosition;
    elements?: CertificateElement[];
  }
): Promise<{ skippedExternalImages: string[] }> {
  const { canvas, skippedExternalImages } = await renderCertificateToCanvas(
    design,
    data,
    2,
    options
  );
  const pdfBlob = await buildA4LandscapePdfFromCanvas(canvas);
  const url = URL.createObjectURL(pdfBlob);
  const safeBase = (fileBaseName || `certificate-${data.certificateId}`)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'certificate';

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeBase}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return { skippedExternalImages };
}
