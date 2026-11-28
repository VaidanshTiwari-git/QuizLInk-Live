export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_COMPRESSED_DATA_BYTES = 300 * 1024; // 300 KB
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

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

  if (
    mime === 'image/gif' &&
    img.naturalWidth <= options.maxWidth &&
    (!options.targetMaxBytes || file.size <= options.targetMaxBytes) &&
    file.size <= MAX_COMPRESSED_DATA_BYTES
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

  const preferredMime =
    mime === 'image/png' ? 'image/webp' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
  let contentType = preferredMime;
  let ext = contentType === 'image/webp' ? 'webp' : 'jpg';

  let blob = await canvasToBlob(canvas, contentType, 0.85);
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
      const candidate = await canvasToBlob(
        canvas,
        contentType === 'image/webp' ? 'image/webp' : fallbackType,
        step.quality
      );
      blob = candidate;
      contentType = candidate.type || fallbackType;
      ext = contentType === 'image/webp' ? 'webp' : 'jpg';
      if (candidate.size <= options.targetMaxBytes) {
        break;
      }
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

export async function createCompressedImageDataUrl(
  file: File,
  maxWidth: number
): Promise<string> {
  const { blob } = await compressAndResizeImage(file, {
    maxWidth: Math.min(maxWidth, 1000),
    targetMaxBytes: MAX_COMPRESSED_DATA_BYTES,
  });
  if (blob.size > MAX_COMPRESSED_DATA_BYTES) {
    throw new Error('Image is still larger than 300 KB after compression. Please use an image URL.');
  }
  const dataUrl = await blobToDataUrl(blob);
  if (dataUrl.length > 420_000) {
    throw new Error('Encoded image exceeds the 300 KB limit. Please choose a smaller image or paste a URL.');
  }
  return dataUrl;
}
