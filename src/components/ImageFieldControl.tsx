import React, { useRef, useState } from 'react';
import { AlertCircle, Link as LinkIcon, Trash2, Upload } from 'lucide-react';
import { isSafeImageSource } from '../utils/format';
import {
  createInlineFallbackDataUrl,
  deleteStorageImageByUrl,
  STORAGE_UNAVAILABLE_MESSAGE,
  StorageUnavailableError,
  uploadQuizImageToStorage,
  validateImageFile,
} from '../utils/imageUpload';
import { SafeImage } from './SafeImage';

interface ImageFieldControlProps {
  id: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  ownerId: string;
  quizId: string;
  slotPath: string;
  maxWidth: number;
  placeholder?: string;
  allowInlineFallback: boolean;
  onEnableInlineFallback?: () => void;
  onUploadStateChange?: (uploading: boolean) => void;
  previewClassName?: string;
}

export const ImageFieldControl: React.FC<ImageFieldControlProps> = ({
  id,
  label,
  value,
  onChange,
  ownerId,
  quizId,
  slotPath,
  maxWidth,
  placeholder = 'https://... or Google Drive share link',
  allowInlineFallback,
  onEnableInlineFallback,
  onUploadStateChange,
  previewClassName = 'w-full max-h-40 object-contain bg-slate-50 dark:bg-slate-800',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingFallbackFileRef = useRef<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [storageUnavailable, setStorageUnavailable] = useState(false);

  const isInlineDataUrl = value.startsWith('data:image/');

  const setUploadingState = (next: boolean) => {
    setUploading(next);
    onUploadStateChange?.(next);
  };

  const handleFileUpload = async (file: File, forceInlineFallback = false) => {
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setError(validationErr);
      setStorageUnavailable(false);
      return;
    }

    setError(null);
    setStorageUnavailable(false);
    setProgress(5);
    setUploadingState(true);

    const previousValue = value;

    try {
      let nextUrl = '';
      if (forceInlineFallback || allowInlineFallback) {
        setProgress(45);
        nextUrl = await createInlineFallbackDataUrl(file, maxWidth);
        setProgress(100);
      } else {
        nextUrl = await uploadQuizImageToStorage({
          ownerId,
          quizId,
          slotPath,
          file,
          maxWidth,
          onProgress: (pct) => setProgress(pct),
        });
      }

      if (previousValue && previousValue !== nextUrl) {
        deleteStorageImageByUrl(previousValue).catch(() => undefined);
      }

      pendingFallbackFileRef.current = null;
      onChange(nextUrl);
    } catch (err) {
      if (err instanceof StorageUnavailableError) {
        pendingFallbackFileRef.current = file;
        setStorageUnavailable(true);
        setError(STORAGE_UNAVAILABLE_MESSAGE);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to upload image.');
      }
    } finally {
      setUploadingState(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    handleFileUpload(file, false);
  };

  const handleRetryInlineFallback = () => {
    onEnableInlineFallback?.();
    const file = pendingFallbackFileRef.current;
    if (file) {
      handleFileUpload(file, true);
    }
  };

  const handleRemove = () => {
    const current = value;
    setError(null);
    setStorageUnavailable(false);
    onChange('');
    if (current) {
      deleteStorageImageByUrl(current).catch(() => undefined);
    }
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
            disabled={uploading}
            onChange={(e) => {
              setError(null);
              setStorageUnavailable(false);
              onChange(e.target.value);
            }}
            placeholder={placeholder}
            className="flex-1 px-3 py-2 min-h-[40px] text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-200 disabled:opacity-60"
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
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5 shrink-0" />
          {uploading ? `Uploading ${progress}%` : 'Upload from device'}
        </button>
      </div>

      {uploading && (
        <div className="space-y-1">
          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-slate-900 dark:bg-slate-100 transition-all duration-200"
              style={{ width: `${Math.max(8, progress)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Resizing &amp; uploading image... ({progress}%)
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          {storageUnavailable && pendingFallbackFileRef.current && (
            <button
              type="button"
              onClick={handleRetryInlineFallback}
              className="inline-flex items-center px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Store compressed image inside quiz (max 300 KB)
            </button>
          )}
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
            disabled={uploading}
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
