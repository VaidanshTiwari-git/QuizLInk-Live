import React, { useRef, useState } from 'react';
import { AlertCircle, Link as LinkIcon, Trash2, Upload } from 'lucide-react';
import { isSafeImageSource, normalizeImageUrl } from '../utils/format';
import {
  createCompressedImageDataUrl,
  validateImageFile,
} from '../utils/imageUpload';
import { SafeImage } from './SafeImage';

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

  const isInlineDataUrl = value.startsWith('data:image/');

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
    onChange('');
  };

  const maybeExtractImageLink = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (/\/imgres\b/i.test(trimmed) || /drive\.google\.com/i.test(trimmed)) {
      const extracted = normalizeImageUrl(trimmed);
      if (extracted) return extracted;
    }
    return raw;
  };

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
              onChange(maybeExtractImageLink(e.target.value));
            }}
            onBlur={(e) => {
              const extracted = normalizeImageUrl(e.target.value);
              if (extracted && extracted !== e.target.value) {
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

      {error && (
        <div
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {value && isSafeImageSource(value) && (
        <div className="flex items-start gap-3 pt-1">
          <div className="max-w-xs border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
            <SafeImage src={value} alt={`${label} preview`} className={previewClassName} />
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
    </div>
  );
};
