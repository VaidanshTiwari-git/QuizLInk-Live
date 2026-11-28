import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Link as LinkIcon, Trash2, Upload } from 'lucide-react';
import {
  GOOGLE_SEARCH_LINK_ERROR,
  isGoogleSearchOrShareLink,
  isSafeImageSource,
  normalizeImageUrl,
} from '../utils/format';
import {
  createCompressedImageDataUrl,
  validateImageFile,
} from '../utils/imageUpload';
import { SafeImage } from './SafeImage';

export const IMAGE_LOAD_FAILED_ERROR = 'Image could not load. Try another link.';

function maybeConvertImageInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  if (isGoogleSearchOrShareLink(trimmed)) {
    return raw;
  }
  if (/\/imgres\b/i.test(trimmed) || /drive\.google\.com/i.test(trimmed)) {
    const extracted = normalizeImageUrl(trimmed);
    if (extracted) return extracted;
  }
  return raw;
}

interface ImageFieldControlProps {
  id: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  maxWidth: number;
  placeholder?: string;
  onUploadStateChange?: (uploading: boolean) => void;
  previewClassName?: string;
}

export const ImageFieldControl: React.FC<ImageFieldControlProps> = ({
  id,
  label,
  value,
  onChange,
  maxWidth,
  placeholder = 'https://..., Google Drive, or Google Images link',
  onUploadStateChange,
  previewClassName = 'w-full max-h-40 object-contain bg-slate-50 dark:bg-slate-800',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const trimmedValue = value.trim();
  const isInlineDataUrl = value.startsWith('data:image/');
  const isSearchLink = Boolean(trimmedValue) && isGoogleSearchOrShareLink(trimmedValue);
  const convertedUrl =
    !isInlineDataUrl && !isSearchLink && trimmedValue ? normalizeImageUrl(trimmedValue) : '';

  useEffect(() => {
    setLoadFailed(false);
  }, [convertedUrl, value]);

  const setProcessingState = (next: boolean) => {
    setProcessing(next);
    onUploadStateChange?.(next);
  };

  const handleFileSelect = async (file: File) => {
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setError(null);
    setLoadFailed(false);
    setProcessingState(true);

    try {
      const dataUrl = await createCompressedImageDataUrl(file, maxWidth);
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessingState(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    handleFileSelect(file);
  };

  const handleRemove = () => {
    setError(null);
    setLoadFailed(false);
    onChange('');
  };

  const canPreview =
    Boolean(value) &&
    !isSearchLink &&
    isSafeImageSource(value) &&
    (isInlineDataUrl || Boolean(convertedUrl));

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-600 dark:text-slate-400"
      >
        {label}
      </label>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        {isInlineDataUrl ? (
          <div className="flex-1 px-3 py-2 min-h-[40px] flex items-center justify-between gap-2 text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg">
            <span className="inline-flex items-center gap-1.5 truncate">
              <LinkIcon className="w-3.5 h-3.5 shrink-0" />
              Compressed image saved inside quiz
            </span>
            <button
              type="button"
              onClick={handleRemove}
              className="text-xs underline hover:no-underline shrink-0"
            >
              Paste URL instead
            </button>
          </div>
        ) : (
          <input
            id={id}
            type="url"
            value={value}
            disabled={processing}
            onChange={(e) => {
              setError(null);
              setLoadFailed(false);
              onChange(maybeConvertImageInput(e.target.value));
            }}
            onBlur={(e) => {
              const raw = e.target.value;
              if (!raw.trim() || isGoogleSearchOrShareLink(raw)) return;
              const extracted = normalizeImageUrl(raw);
              if (extracted && extracted !== raw) {
                onChange(extracted);
              }
            }}
            placeholder={placeholder}
            className="flex-1 min-w-0 px-3 py-2 min-h-[40px] text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200 disabled:opacity-60"
          />
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFileInputChange}
          className="hidden"
          aria-hidden="true"
        />

        <button
          type="button"
          disabled={processing}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5 shrink-0" />
          {processing ? 'Compressing...' : 'Upload image'}
        </button>
      </div>

      {isSearchLink && (
        <div
          role="alert"
          className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2 flex items-start justify-between gap-2"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="wrap-anywhere">{GOOGLE_SEARCH_LINK_ERROR}</span>
          </div>
          <button
            type="button"
            onClick={handleRemove}
            className="text-xs font-medium underline hover:no-underline shrink-0"
          >
            Clear
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {canPreview && (
        <div className="space-y-1.5 pt-1">
          {loadFailed ? (
            <div className="flex items-start justify-between gap-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{IMAGE_LOAD_FAILED_ERROR}</span>
              </div>
              <button
                type="button"
                onClick={handleRemove}
                disabled={processing}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <div className="max-w-xs border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                <SafeImage
                  src={value}
                  alt={`${label} preview`}
                  className={previewClassName}
                  onLoadSuccess={() => setLoadFailed(false)}
                  onLoadError={() => setLoadFailed(true)}
                />
              </div>
              <button
                type="button"
                onClick={handleRemove}
                disabled={processing}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] text-xs font-medium text-red-600 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          )}

          {!isInlineDataUrl && convertedUrl && (
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
              {convertedUrl}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

interface ArtworkUrlFieldProps {
  index: number;
  value: string;
  onChange: (nextValue: string) => void;
  onRemove: () => void;
}

export const ArtworkUrlField: React.FC<ArtworkUrlFieldProps> = ({
  index,
  value,
  onChange,
  onRemove,
}) => {
  const [loadFailed, setLoadFailed] = useState(false);

  const trimmedValue = value.trim();
  const isSearchLink = Boolean(trimmedValue) && isGoogleSearchOrShareLink(trimmedValue);
  const convertedUrl = !isSearchLink && trimmedValue ? normalizeImageUrl(trimmedValue) : '';

  useEffect(() => {
    setLoadFailed(false);
  }, [convertedUrl, value]);

  const canPreview =
    Boolean(trimmedValue) && !isSearchLink && isSafeImageSource(trimmedValue) && Boolean(convertedUrl);

  return (
    <div className="space-y-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-900/40 p-3">
      <div className="flex items-center gap-2">
        <input
          type="url"
          value={value}
          onChange={(e) => {
            setLoadFailed(false);
            onChange(maybeConvertImageInput(e.target.value));
          }}
          onBlur={(e) => {
            const raw = e.target.value;
            if (!raw.trim() || isGoogleSearchOrShareLink(raw)) return;
            const extracted = normalizeImageUrl(raw);
            if (extracted && extracted !== raw) {
              onChange(extracted);
            }
          }}
          placeholder={`Artwork URL #${index + 1} (https://..., Drive, or Google Images)`}
          aria-label={`Background artwork URL ${index + 1}`}
          className="flex-1 min-w-0 px-3 py-2 text-xs bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200"
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove artwork URL ${index + 1}`}
          className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg shrink-0"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {isSearchLink && (
        <div
          role="alert"
          className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="wrap-anywhere">{GOOGLE_SEARCH_LINK_ERROR}</span>
        </div>
      )}

      {canPreview && (
        <div className="space-y-1.5">
          {loadFailed ? (
            <div
              role="alert"
              className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{IMAGE_LOAD_FAILED_ERROR}</span>
            </div>
          ) : (
            <div className="max-w-xs border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
              <SafeImage
                src={convertedUrl}
                alt={`Background artwork ${index + 1} preview`}
                className="w-full max-h-32 object-cover"
                onLoadSuccess={() => setLoadFailed(false)}
                onLoadError={() => setLoadFailed(true)}
              />
            </div>
          )}
          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
            {convertedUrl}
          </p>
        </div>
      )}
    </div>
  );
};
