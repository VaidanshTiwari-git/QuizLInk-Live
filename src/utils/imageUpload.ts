import {
  deleteObject,
  getDownloadURL,
  listAll,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { storage } from '../firebase/config';

export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_INLINE_FALLBACK_BYTES = 300 * 1024; // 300 KB
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const STORAGE_UNAVAILABLE_MESSAGE =
  'Image upload needs Firebase Storage. Use an image link instead, or ask the admin to enable Storage.';

export class StorageUnavailableError extends Error {
  constructor(message = STORAGE_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}

export function validateImageFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const validExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);

  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) && !validExt) {
    return 'Unsupported file type. Please choose a JPG, PNG, WebP, or GIF image.';
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return `This file is ${mb} MB. Please choose an image that is 5 MB or smaller.`;
  }
  return null;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to compress image.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

export async function compressAndResizeImage(
  file: File,
  options: { maxWidth: number; targetMaxBytes?: number }
): Promise<{ blob: Blob; contentType: string; ext: string }> {
  const mime = (file.type || '').toLowerCase();
  const img = await loadImageElement(file);

  // Preserve animated GIFs when already within target dimensions and size
  if (
    mime === 'image/gif' &&
    img.naturalWidth <= options.maxWidth &&
    (!options.targetMaxBytes || file.size <= options.targetMaxBytes) &&
    file.size <= 2 * 1024 * 1024
  ) {
    return { blob: file, contentType: 'image/gif', ext: 'gif' };
  }

  let width = img.naturalWidth || img.width || options.maxWidth;
  let height = img.naturalHeight || img.height || options.maxWidth;

  if (width > options.maxWidth) {
    const ratio = options.maxWidth / width;
    width = options.maxWidth;
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image processing.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  // Prefer WebP for best compression/alpha support, fallback to JPEG if needed
  const preferredMime = mime === 'image/png' ? 'image/webp' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
  let contentType = preferredMime;
  let ext = contentType === 'image/webp' ? 'webp' : 'jpg';

  let blob = await canvasToBlob(canvas, contentType, 0.85);
  // Fallback if browser doesn't support WebP encoding (e.g., older Safari returns image/png)
  if (blob.type !== contentType) {
    contentType = mime === 'image/png' ? 'image/png' : 'image/jpeg';
    ext = contentType === 'image/png' ? 'png' : 'jpg';
    blob = await canvasToBlob(canvas, contentType, 0.85);
  }

  if (options.targetMaxBytes && blob.size > options.targetMaxBytes) {
    const fallbackType = 'image/jpeg';
    const attempts = [
      { scale: 1, quality: 0.72 },
      { scale: 1, quality: 0.55 },
      { scale: 0.75, quality: 0.6 },
      { scale: 0.55, quality: 0.52 },
      { scale: 0.4, quality: 0.48 },
    ];
    for (const step of attempts) {
      const targetW = Math.max(120, Math.round(width * step.scale));
      const targetH = Math.max(120, Math.round(height * step.scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const candidate = await canvasToBlob(canvas, contentType === 'image/webp' ? 'image/webp' : fallbackType, step.quality);
      if (candidate.size <= options.targetMaxBytes) {
        blob = candidate;
        contentType = candidate.type || fallbackType;
        ext = contentType === 'image/webp' ? 'webp' : 'jpg';
        break;
      }
      blob = candidate;
      contentType = candidate.type || fallbackType;
      ext = contentType === 'image/webp' ? 'webp' : 'jpg';
    }
  }

  return { blob, contentType, ext };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to encode image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read compressed image.'));
    reader.readAsDataURL(blob);
  });
}

export async function createInlineFallbackDataUrl(
  file: File,
  maxWidth: number
): Promise<string> {
  const { blob } = await compressAndResizeImage(file, {
    maxWidth: Math.min(maxWidth, 1000),
    targetMaxBytes: MAX_INLINE_FALLBACK_BYTES,
  });
  if (blob.size > MAX_INLINE_FALLBACK_BYTES) {
    throw new Error('Image is still larger than 300 KB after compression. Please use an image URL.');
  }
  const dataUrl = await blobToDataUrl(blob);
  if (dataUrl.length > 420_000) {
    throw new Error('Encoded image exceeds the 300 KB fallback limit. Please choose a smaller image.');
  }
  return dataUrl;
}

function isStorageUnavailableFirebaseError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/unknown' ||
    code === 'storage/retry-limit-exceeded' ||
    code === 'storage/unauthenticated' ||
    code === 'storage/unauthorized' ||
    msg.includes('not found') ||
    msg.includes('cors') ||
    msg.includes('network') ||
    msg.includes('retry') ||
    msg.includes('bucket') ||
    msg.includes('404')
  );
}

export async function uploadQuizImageToStorage(params: {
  ownerId: string;
  quizId: string;
  slotPath: string; // e.g., 'theme/logo' or 'questions/q_123'
  file: File;
  maxWidth: number;
  onProgress?: (percent: number) => void;
}): Promise<string> {
  if (!storage) {
    throw new StorageUnavailableError();
  }

  const { blob, contentType, ext } = await compressAndResizeImage(params.file, {
    maxWidth: params.maxWidth,
  });

  const fullPath = `quizzes/${params.ownerId}/${params.quizId}/${params.slotPath}.${ext}`;
  const storageRef = ref(storage, fullPath);

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const task = uploadBytesResumable(storageRef, blob, {
      contentType,
      cacheControl: 'public,max-age=31536000',
      customMetadata: {
        ownerId: params.ownerId,
        quizId: params.quizId,
      },
    });

    // Guard against hanging retries if Storage bucket does not exist or CORS blocks
    const timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          task.cancel();
        } catch {
          // ignore
        }
        reject(new StorageUnavailableError());
      }
    }, 9000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          params.onProgress?.(pct);
        }
      },
      (err) => {
        clearTimeout(timeoutId);
        if (settled) return;
        settled = true;
        if (isStorageUnavailableFirebaseError(err)) {
          reject(new StorageUnavailableError());
        } else {
          reject(err instanceof Error ? err : new Error('Image upload failed.'));
        }
      },
      async () => {
        clearTimeout(timeoutId);
        if (settled) return;
        settled = true;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          params.onProgress?.(100);
          resolve(url);
        } catch (err) {
          if (isStorageUnavailableFirebaseError(err)) {
            reject(new StorageUnavailableError());
          } else {
            reject(err instanceof Error ? err : new Error('Unable to get uploaded image URL.'));
          }
        }
      }
    );
  });
}

export async function deleteStorageImageByUrl(url: string): Promise<void> {
  if (!storage || !url) return;
  if (!url.includes('firebasestorage.googleapis.com')) return;
  try {
    const fileRef = ref(storage, url);
    await deleteObject(fileRef);
  } catch {
    // Best-effort cleanup; ignore missing files or disabled Storage
  }
}

async function deleteFolderRecursively(folderRef: ReturnType<typeof ref>): Promise<void> {
  const res = await listAll(folderRef);
  await Promise.all([
    ...res.items.map((item) => deleteObject(item).catch(() => undefined)),
    ...res.prefixes.map((sub) => deleteFolderRecursively(sub)),
  ]);
}

export async function deleteQuizStorageFolder(ownerId: string, quizId: string): Promise<void> {
  if (!storage) return;
  try {
    await deleteFolderRecursively(ref(storage, `quizzes/${ownerId}/${quizId}`));
  } catch {
    // Ignore when Storage is disabled or folder does not exist
  }
}
