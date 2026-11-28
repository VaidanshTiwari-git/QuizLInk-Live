import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import {
  CertificateDesign,
  CertificateElement,
  CertificateNamePosition,
} from '../types/quiz';
import {
  CERT_HEIGHT,
  CERT_WIDTH,
  CertificateData,
  DEFAULT_CERTIFICATE_NAME_POS,
  fitCertificateTextFontSize,
  resolveCertificateElementDisplayText,
  resolveCertificatePlaceholders,
  sanitizeCertificateDesign,
  sanitizeCertificateElements,
  sanitizeCertificateNamePos,
} from '../utils/certificate';
import { isSafeImageSource } from '../utils/format';
import { resolveFontFamilyCss } from '../utils/quizTheme';
import { SafeImage } from './SafeImage';

export type CertificateInteractiveTarget =
  | 'title'
  | 'name'
  | 'score'
  | 'date'
  | 'id'
  | 'signature'
  | null;

interface CertificatePreviewProps {
  design: CertificateDesign;
  data: CertificateData;
  templateUrl?: string;
  namePos?: CertificateNamePosition;
  elements?: CertificateElement[];
  showNameMarker?: boolean;
  isBuilderPreview?: boolean;
  interactiveTarget?: CertificateInteractiveTarget;
  interactiveElementId?: string | null;
  onSelectPosition?: (
    target: Exclude<CertificateInteractiveTarget, null>,
    pos: { x: number; y: number }
  ) => void;
  onSelectTarget?: (target: Exclude<CertificateInteractiveTarget, null>) => void;
  onSelectElement?: (id: string) => void;
  onMoveElement?: (id: string, pos: { x: number; y: number }) => void;
  allowExpand?: boolean;
  className?: string;
}

const CertificateStage: React.FC<{
  design: CertificateDesign;
  data: CertificateData;
  templateUrl?: string;
  namePos?: CertificateNamePosition;
  elements?: CertificateElement[];
  showNameMarker?: boolean;
  isBuilderPreview?: boolean;
  interactiveTarget?: CertificateInteractiveTarget;
  interactiveElementId?: string | null;
  onSelectPosition?: CertificatePreviewProps['onSelectPosition'];
  onSelectTarget?: CertificatePreviewProps['onSelectTarget'];
  onSelectElement?: CertificatePreviewProps['onSelectElement'];
  onMoveElement?: CertificatePreviewProps['onMoveElement'];
}> = ({
  design: rawDesign,
  data,
  templateUrl,
  namePos: rawNamePos,
  elements: rawElements,
  showNameMarker = false,
  isBuilderPreview = false,
  interactiveTarget = null,
  interactiveElementId = null,
  onSelectPosition,
  onSelectTarget,
  onSelectElement,
  onMoveElement,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const draggingRef = useRef(false);

  const design = sanitizeCertificateDesign(rawDesign);
  const customElements =
    Array.isArray(rawElements) && rawElements.length > 0
      ? sanitizeCertificateElements(rawElements)
      : [];
  const hasCustomElements = customElements.length > 0;
  const fontCss = resolveFontFamilyCss(design.fontFamily);
  const effectiveTemplateUrl = (
    templateUrl ||
    (design.designMode === 'template' ? design.templateImageUrl : '') ||
    ''
  ).trim();
  const isTemplateMode =
    Boolean(effectiveTemplateUrl) && isSafeImageSource(effectiveTemplateUrl);
  const effectiveNamePos = sanitizeCertificateNamePos(
    rawNamePos || {
      x: design.namePosition.x,
      y: design.namePosition.y,
      width: DEFAULT_CERTIFICATE_NAME_POS.width,
    }
  );
  const align = design.textAlign || 'center';

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setScale(w / CERT_WIDTH);
      }
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const updatePosFromPointer = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(5, Math.min(95, Math.round(((clientX - rect.left) / rect.width) * 1000) / 10));
    const yPct = Math.max(5, Math.min(95, Math.round(((clientY - rect.top) / rect.height) * 1000) / 10));
    if (hasCustomElements && interactiveElementId && onMoveElement) {
      onMoveElement(interactiveElementId, { x: xPct, y: yPct });
      return;
    }
    if (interactiveTarget && onSelectPosition) {
      onSelectPosition(interactiveTarget, {
        x: xPct,
        y: Math.max(8, Math.min(94, yPct)),
      });
    }
  };

  const resolvedTitle = resolveCertificatePlaceholders(design.titleText, data).trim();
  const resolvedSubtitle = resolveCertificatePlaceholders(design.subtitleText, data).trim();
  const resolvedBody = resolveCertificatePlaceholders(design.bodyText, data).trim();

  const blockAlignTransform =
    align === 'left'
      ? 'translate(0%, -50%)'
      : align === 'right'
      ? 'translate(-100%, -50%)'
      : 'translate(-50%, -50%)';

  const getAlignedBlockLeft = (posXPercent: number, blockWidthPx = CERT_WIDTH * 0.8): number => {
    const center = (posXPercent / 100) * CERT_WIDTH;
    if (align === 'left') return Math.max(56, center - blockWidthPx / 2);
    if (align === 'right') return Math.min(CERT_WIDTH - 56, center + blockWidthPx / 2);
    return center;
  };

  const backgroundStyle: React.CSSProperties = isTemplateMode
    ? { backgroundColor: '#FFFFFF' }
    : design.backgroundType === 'gradient'
    ? {
        backgroundImage: `linear-gradient(135deg, ${design.gradientStartColor} 0%, ${design.gradientEndColor} 100%)`,
      }
    : {
        backgroundColor: design.backgroundColor,
      };

  const bw = design.borderWidth;
  const pad = 20;
  const borderRadiusPx =
    design.cornerStyle === 'rounded' ? 24 : design.cornerStyle === 'ornate' ? 12 : 0;

  const isTargetInteractive = hasCustomElements
    ? Boolean(interactiveElementId && onMoveElement)
    : Boolean(interactiveTarget && onSelectPosition);

  const badgeClass = (target: Exclude<CertificateInteractiveTarget, null>) =>
    interactiveTarget === target
      ? 'ring-2 ring-blue-600 ring-offset-2 rounded-lg bg-blue-500/5'
      : onSelectTarget
      ? 'hover:ring-1 hover:ring-blue-400/70 rounded-lg cursor-pointer'
      : '';

  const scoreLabel = data.isPendingGrading
    ? `${data.quizTitle} · Submitted`
    : `Score: ${data.scoreText} (${data.percentText})`;

  const datePos = design.datePosition || { x: 50, y: 71 };

  const maxTemplateNamePx = Math.max(80, (effectiveNamePos.width / 100) * CERT_WIDTH * 0.94);
  const fittedTemplateNameSize = fitCertificateTextFontSize(
    data.studentName,
    fontCss,
    design.nameSize,
    maxTemplateNamePx,
    12,
    700
  );

  const logoX =
    align === 'left'
      ? 72
      : align === 'right'
      ? CERT_WIDTH - 72 - 180
      : (CERT_WIDTH - 180) / 2;
  const logoY = Math.max(40, (design.titlePosition.y / 100) * CERT_HEIGHT - 114);

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        if (!isTargetInteractive) return;
        draggingRef.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors
        }
        updatePosFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current || !isTargetInteractive) return;
        updatePosFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm select-none bg-white ${
        isTargetInteractive ? 'cursor-crosshair touch-none' : ''
      }`}
      style={{ aspectRatio: `${CERT_WIDTH} / ${CERT_HEIGHT}` }}
    >
      <div
        style={{
          width: `${CERT_WIDTH}px`,
          height: `${CERT_HEIGHT}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          fontFamily: fontCss,
          ...backgroundStyle,
        }}
        className="relative overflow-hidden"
      >
        {/* Background / Template Image */}
        {isTemplateMode ? (
          <SafeImage
            src={effectiveTemplateUrl}
            alt="Certificate template background"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        ) : (
          design.backgroundType === 'image' &&
          design.backgroundImageUrl &&
          isSafeImageSource(design.backgroundImageUrl) && (
            <>
              <SafeImage
                src={design.backgroundImageUrl}
                alt="Certificate background"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.72)' }}
              />
            </>
          )
        )}

        {/* Borders (Custom Fallback Mode) */}
        {!isTemplateMode && bw > 0 && (
          <>
            <div
              aria-hidden="true"
              className="absolute pointer-events-none"
              style={{
                left: `${pad}px`,
                top: `${pad}px`,
                right: `${pad}px`,
                bottom: `${pad}px`,
                borderWidth: `${bw}px`,
                borderStyle: 'solid',
                borderColor: design.borderColor,
                borderRadius: `${borderRadiusPx}px`,
              }}
            />
            {design.cornerStyle === 'ornate' && (
              <>
                <div
                  aria-hidden="true"
                  className="absolute pointer-events-none"
                  style={{
                    left: `${pad + bw + 10}px`,
                    top: `${pad + bw + 10}px`,
                    right: `${pad + bw + 10}px`,
                    bottom: `${pad + bw + 10}px`,
                    borderWidth: '1.75px',
                    borderStyle: 'solid',
                    borderColor: design.accentColor,
                    borderRadius: '6px',
                  }}
                />
                {[
                  { left: pad + bw + 6, top: pad + bw + 6 },
                  { right: pad + bw + 6, top: pad + bw + 6 },
                  { left: pad + bw + 6, bottom: pad + bw + 6 },
                  { right: pad + bw + 6, bottom: pad + bw + 6 },
                ].map((pos, i) => (
                  <div
                    key={i}
                    aria-hidden="true"
                    className="absolute pointer-events-none"
                    style={{
                      ...pos,
                      width: '14px',
                      height: '14px',
                      backgroundColor: design.borderColor,
                    }}
                  />
                ))}
              </>
            )}
          </>
        )}

        {hasCustomElements ? (
          <>
            {customElements.map((el) => {
              const isSelected = interactiveElementId === el.id;
              const alignTransform =
                el.align === 'left'
                  ? 'translate(0%, -50%)'
                  : el.align === 'right'
                  ? 'translate(-100%, -50%)'
                  : 'translate(-50%, -50%)';
              const elClass = isSelected
                ? 'ring-2 ring-blue-600 ring-offset-2 rounded-lg bg-blue-500/5'
                : onSelectElement
                ? 'hover:ring-1 hover:ring-blue-400/70 rounded-lg cursor-pointer'
                : '';

              if (el.type === 'logo') {
                const maxW = Math.max(60, ((el.width ?? 16) / 100) * CERT_WIDTH);
                const hasImg = Boolean(design.logoUrl && isSafeImageSource(design.logoUrl));
                if (!hasImg && !isBuilderPreview) return null;
                return (
                  <div
                    key={el.id}
                    onClick={(e) => {
                      if (!onSelectElement) return;
                      e.stopPropagation();
                      onSelectElement(el.id);
                    }}
                    className={`absolute flex items-center justify-center p-1 ${elClass}`}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${maxW}px`,
                      height: '88px',
                      transform: alignTransform,
                      justifyContent:
                        el.align === 'left'
                          ? 'flex-start'
                          : el.align === 'right'
                          ? 'flex-end'
                          : 'center',
                    }}
                  >
                    {hasImg ? (
                      <SafeImage
                        src={design.logoUrl}
                        alt="Certificate logo"
                        className="max-w-full max-h-full object-contain pointer-events-none"
                      />
                    ) : (
                      <span className="px-3 py-1.5 rounded border border-dashed border-slate-400 text-xs font-medium text-slate-500 bg-white/80">
                        Logo
                      </span>
                    )}
                  </div>
                );
              }

              if (el.type === 'signature') {
                const boxW = Math.max(80, ((el.width ?? 18) / 100) * CERT_WIDTH);
                const hasImg = Boolean(design.signatureUrl && isSafeImageSource(design.signatureUrl));
                if (!hasImg && !isBuilderPreview) return null;
                return (
                  <div
                    key={el.id}
                    onClick={(e) => {
                      if (!onSelectElement) return;
                      e.stopPropagation();
                      onSelectElement(el.id);
                    }}
                    className={`absolute flex items-center justify-center p-1 ${elClass}`}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${boxW}px`,
                      height: '64px',
                      transform: alignTransform,
                      justifyContent:
                        el.align === 'left'
                          ? 'flex-start'
                          : el.align === 'right'
                          ? 'flex-end'
                          : 'center',
                    }}
                  >
                    {hasImg ? (
                      <SafeImage
                        src={design.signatureUrl}
                        alt="Organiser signature"
                        className="max-w-full max-h-full object-contain pointer-events-none"
                      />
                    ) : (
                      <span className="px-3 py-1.5 rounded border border-dashed border-slate-400 text-xs font-medium text-slate-500 bg-white/80">
                        Signature
                      </span>
                    )}
                  </div>
                );
              }

              if (el.type === 'student_name') {
                const maxNamePx = Math.max(80, ((el.width ?? 54) / 100) * CERT_WIDTH * 0.94);
                const fittedSize = fitCertificateTextFontSize(
                  data.studentName,
                  fontCss,
                  el.fontSize,
                  maxNamePx,
                  12,
                  el.bold ? 700 : 500,
                  el.italic
                );
                const markerLeftPct = el.x;
                const markerTransform =
                  el.align === 'left'
                    ? 'translate(0%, 0%)'
                    : el.align === 'right'
                    ? 'translate(-100%, 0%)'
                    : 'translate(-50%, 0%)';

                return (
                  <React.Fragment key={el.id}>
                    <div
                      onClick={(e) => {
                        if (!onSelectElement) return;
                        e.stopPropagation();
                        onSelectElement(el.id);
                      }}
                      className={`absolute px-2 py-0.5 ${elClass}`}
                      style={{
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        width: `${maxNamePx}px`,
                        transform: alignTransform,
                        textAlign: el.align,
                        color: el.color,
                        fontSize: `${fittedSize}px`,
                        fontWeight: el.bold ? 700 : 500,
                        fontStyle: el.italic ? 'italic' : 'normal',
                        lineHeight: 1.15,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {data.studentName}
                    </div>
                    {showNameMarker && (
                      <div
                        aria-hidden="true"
                        className="absolute pointer-events-none"
                        style={{
                          left: `${markerLeftPct}%`,
                          top: `calc(${el.y}% + ${Math.round(fittedSize * 0.62)}px)`,
                          width: `${el.width ?? 54}%`,
                          transform: markerTransform,
                          borderTop: '3px solid #EF4444',
                        }}
                      />
                    )}
                  </React.Fragment>
                );
              }

              const displayText = resolveCertificateElementDisplayText(
                el,
                data,
                design,
                isBuilderPreview
              ).trim();
              if (!displayText) return null;

              const maxBlockW = Math.max(120, ((el.width ?? 76) / 100) * CERT_WIDTH);
              return (
                <div
                  key={el.id}
                  onClick={(e) => {
                    if (!onSelectElement) return;
                    e.stopPropagation();
                    onSelectElement(el.id);
                  }}
                  className={`absolute px-2.5 py-1 ${elClass}`}
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    maxWidth: `${maxBlockW}px`,
                    width: `${maxBlockW}px`,
                    transform: alignTransform,
                    textAlign: el.align,
                    color: el.color,
                    fontSize: `${el.fontSize}px`,
                    fontWeight: el.bold ? 700 : 400,
                    fontStyle: el.italic ? 'italic' : 'normal',
                    fontFamily:
                      el.type === 'certificate_id'
                        ? '"JetBrains Mono", ui-monospace, monospace'
                        : fontCss,
                    lineHeight: 1.32,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'break-word',
                  }}
                >
                  {displayText}
                </div>
              );
            })}
          </>
        ) : (
          <>
        {/* Logo (Custom Fallback Mode) */}
        {!isTemplateMode && design.logoUrl && isSafeImageSource(design.logoUrl) && (
          <div
            className="absolute flex items-center justify-center pointer-events-none"
            style={{
              left: `${logoX}px`,
              top: `${logoY}px`,
              width: '180px',
              height: '68px',
              justifyContent:
                align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center',
            }}
          >
            <SafeImage
              src={design.logoUrl}
              alt="Certificate logo"
              className="max-w-full max-h-full object-contain"
            />
          </div>
        )}

        {/* Title & Subtitle (Custom Fallback Mode) */}
        {!isTemplateMode && (
          <div
            onClick={(e) => {
              if (!onSelectTarget) return;
              e.stopPropagation();
              onSelectTarget('title');
            }}
            className={`absolute px-3 py-1.5 ${badgeClass('title')}`}
            style={{
              left: `${getAlignedBlockLeft(design.titlePosition.x)}px`,
              top: `${design.titlePosition.y}%`,
              transform: blockAlignTransform,
              width: `${CERT_WIDTH * 0.8}px`,
              textAlign: align,
            }}
          >
            {resolvedTitle && (
              <div
                style={{
                  color: design.textColor,
                  fontSize: `${design.titleSize}px`,
                  fontWeight: 700,
                  lineHeight: 1.18,
                }}
              >
                {resolvedTitle}
              </div>
            )}
            {resolvedSubtitle && (
              <div
                style={{
                  color: design.textColor,
                  opacity: 0.78,
                  fontSize: `${design.subtitleSize}px`,
                  fontWeight: 500,
                  marginTop: `${Math.round(design.titleSize * 0.28)}px`,
                }}
              >
                {resolvedSubtitle}
              </div>
            )}
          </div>
        )}

        {/* Student Name */}
        {!isTemplateMode ? (
          <div
            onClick={(e) => {
              if (!onSelectTarget) return;
              e.stopPropagation();
              onSelectTarget('name');
            }}
            className={`absolute px-3 py-1 ${badgeClass('name')}`}
            style={{
              left: `${getAlignedBlockLeft(design.namePosition.x)}px`,
              top: `${design.namePosition.y}%`,
              transform: blockAlignTransform,
              width: `${CERT_WIDTH * 0.8}px`,
              textAlign: align,
            }}
          >
            <div
              style={{
                color: design.accentColor || design.textColor,
                fontSize: `${design.nameSize}px`,
                fontWeight: 700,
                lineHeight: 1.15,
                whiteSpace: 'nowrap',
              }}
            >
              {data.studentName}
            </div>
            <div
              aria-hidden="true"
              style={{
                height: '1.5px',
                width: '320px',
                maxWidth: '75%',
                backgroundColor: design.borderColor,
                opacity: 0.45,
                marginTop: `${Math.round(design.nameSize * 0.28)}px`,
                marginLeft: align === 'left' ? 0 : 'auto',
                marginRight: align === 'right' ? 0 : 'auto',
              }}
            />
          </div>
        ) : (
          <>
            {showNameMarker && (
              <div
                aria-hidden="true"
                className="absolute pointer-events-none"
                style={{
                  left: `${effectiveNamePos.x}%`,
                  top: `${effectiveNamePos.y}%`,
                  width: `${effectiveNamePos.width}%`,
                  transform: 'translate(-50%, 0%)',
                  borderTop: '3px solid #EF4444',
                }}
              />
            )}
            <div
              onClick={(e) => {
                if (!onSelectTarget) return;
                e.stopPropagation();
                onSelectTarget('name');
              }}
              className={`absolute px-2 ${badgeClass('name')}`}
              style={{
                left: `${effectiveNamePos.x}%`,
                top: `${effectiveNamePos.y}%`,
                width: `${effectiveNamePos.width}%`,
                transform: 'translate(-50%, -100%)',
                textAlign: 'center',
              }}
            >
              <div
                style={{
                  color: design.nameColor || '#0F172A',
                  fontSize: `${fittedTemplateNameSize}px`,
                  fontWeight: 700,
                  lineHeight: 1.12,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {data.studentName}
              </div>
            </div>
          </>
        )}

        {/* Body / Score Block */}
        {!isTemplateMode ? (
          resolvedBody && (
            <div
              onClick={(e) => {
                if (!onSelectTarget) return;
                e.stopPropagation();
                onSelectTarget('score');
              }}
              className={`absolute px-3 py-1 ${badgeClass('score')}`}
              style={{
                left: `${getAlignedBlockLeft(design.scorePosition.x, CERT_WIDTH * 0.72)}px`,
                top: `${Math.max(design.namePosition.y + 10, design.scorePosition.y)}%`,
                transform: blockAlignTransform,
                width: `${CERT_WIDTH * 0.72}px`,
                textAlign: align,
                color: design.textColor,
                opacity: 0.9,
                fontSize: `${design.bodySize}px`,
                lineHeight: 1.45,
                whiteSpace: 'pre-wrap',
              }}
            >
              {resolvedBody}
            </div>
          )
        ) : (
          <>
            <div
              onClick={(e) => {
                if (!onSelectTarget) return;
                e.stopPropagation();
                onSelectTarget('score');
              }}
              className={`absolute px-3 py-1 ${badgeClass('score')}`}
              style={{
                left: `${design.scorePosition.x}%`,
                top: `${design.scorePosition.y}%`,
                transform: 'translate(-50%, -50%)',
                maxWidth: `${CERT_WIDTH * 0.78}px`,
                textAlign: 'center',
                color: design.textColor || '#1E293B',
                fontSize: `${Math.max(13, design.bodySize)}px`,
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              {scoreLabel}
            </div>

            <div
              onClick={(e) => {
                if (!onSelectTarget) return;
                e.stopPropagation();
                onSelectTarget('date');
              }}
              className={`absolute px-3 py-1 ${badgeClass('date')}`}
              style={{
                left: `${datePos.x}%`,
                top: `${datePos.y}%`,
                transform: 'translate(-50%, -50%)',
                textAlign: 'center',
                color: design.textColor || '#1E293B',
                fontSize: `${Math.max(12, design.bodySize - 2)}px`,
                fontWeight: 500,
                whiteSpace: 'nowrap',
              }}
            >
              Date: {data.dateText}
            </div>
          </>
        )}

        {/* Certificate ID */}
        <div
          onClick={(e) => {
            if (!onSelectTarget) return;
            e.stopPropagation();
            onSelectTarget('id');
          }}
          className={`absolute px-3 py-1 ${badgeClass('id')}`}
          style={{
            left: `${design.idPosition.x}%`,
            top: `${design.idPosition.y}%`,
            transform: 'translate(-50%, -50%)',
            textAlign: 'center',
            color: design.textColor || '#1E293B',
            opacity: isTemplateMode ? 1 : 0.72,
            whiteSpace: 'nowrap',
          }}
        >
          <div
            style={{
              fontFamily: '"JetBrains Mono", ui-monospace, monospace',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {isTemplateMode ? `ID: ${data.certificateId}` : `Certificate ID: ${data.certificateId}`}
          </div>
          {!isTemplateMode && (
            <div style={{ fontSize: '13px', marginTop: '3px' }}>Issued {data.dateText}</div>
          )}
        </div>

        {/* Signature & Organiser */}
        {(Boolean(design.signatureUrl && isSafeImageSource(design.signatureUrl)) ||
          Boolean(design.organiserName.trim())) && (
          <div
            onClick={(e) => {
              if (!onSelectTarget) return;
              e.stopPropagation();
              onSelectTarget('signature');
            }}
            className={`absolute px-3 py-1 flex flex-col items-center ${badgeClass('signature')}`}
            style={{
              left: `${design.signaturePosition.x}%`,
              top: `${design.signaturePosition.y}%`,
              transform: 'translate(-50%, -50%)',
              minWidth: '180px',
            }}
          >
            {design.signatureUrl && isSafeImageSource(design.signatureUrl) && (
              <SafeImage
                src={design.signatureUrl}
                alt="Organiser signature"
                className="max-w-[160px] max-h-[54px] object-contain mb-1.5"
              />
            )}
            <div
              aria-hidden="true"
              style={{
                width: '180px',
                height: '1.25px',
                backgroundColor: design.textColor,
                opacity: 0.45,
              }}
            />
            {design.organiserName.trim() && (
              <div
                style={{
                  color: design.textColor,
                  fontSize: '15px',
                  fontWeight: 600,
                  marginTop: '6px',
                  whiteSpace: 'nowrap',
                }}
              >
                {design.organiserName.trim()}
              </div>
            )}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
};

export const CertificatePreview: React.FC<CertificatePreviewProps> = ({
  design,
  data,
  templateUrl,
  namePos,
  elements,
  showNameMarker = false,
  isBuilderPreview = false,
  interactiveTarget = null,
  interactiveElementId = null,
  onSelectPosition,
  onSelectTarget,
  onSelectElement,
  onMoveElement,
  allowExpand = false,
  className = '',
}) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`relative ${className}`}>
      <CertificateStage
        design={design}
        data={data}
        templateUrl={templateUrl}
        namePos={namePos}
        elements={elements}
        showNameMarker={showNameMarker}
        isBuilderPreview={isBuilderPreview}
        interactiveTarget={interactiveTarget}
        interactiveElementId={interactiveElementId}
        onSelectPosition={onSelectPosition}
        onSelectTarget={onSelectTarget}
        onSelectElement={onSelectElement}
        onMoveElement={onMoveElement}
      />

      {allowExpand && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Expand certificate preview"
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          View larger preview
        </button>
      )}

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full certificate preview"
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-6"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-4xl space-y-3">
            <div className="flex items-center justify-between text-white">
              <span className="text-xs font-mono opacity-85">
                Certificate ID: {data.certificateId}
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close expanded preview"
                className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <CertificateStage
              design={design}
              data={data}
              templateUrl={templateUrl}
              namePos={namePos}
              elements={elements}
              isBuilderPreview={isBuilderPreview}
            />
          </div>
        </div>
      )}
    </div>
  );
};
