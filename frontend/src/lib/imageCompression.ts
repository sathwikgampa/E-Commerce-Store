const MAX_DIMENSION = 1200;
const OUTPUT_QUALITY = 0.82;
const MAX_INPUT_BYTES = 20 * 1024 * 1024; // 20 MB raw phone photo limit

export interface CompressedImageResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

const loadImageElement = (file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });

const canvasToBlob = (canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), mime, quality));

/**
 * Resize and compress a product photo in-browser before uploading so large
 * phone camera photos do not bloat storage or slow down the storefront.
 */
export async function compressProductImage(file: File): Promise<CompressedImageResult> {
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WEBP image.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image is too large (maximum 20 MB).');
  }

  let source: Awaited<ReturnType<typeof loadImageElement>>;
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      source = {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      source = await loadImageElement(file);
    }
  } else {
    source = await loadImageElement(file);
  }

  try {
    const longestSide = Math.max(source.width, source.height, 1);
    const scale = longestSide > MAX_DIMENSION ? MAX_DIMENSION / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(source.width * scale));
    const targetHeight = Math.max(1, Math.round(source.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        file,
        originalBytes: file.size,
        compressedBytes: file.size,
        width: source.width,
        height: source.height,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    source.draw(ctx, targetWidth, targetHeight);

    // Prefer WebP for compact storefront delivery; fall back to JPEG when needed
    let blob = await canvasToBlob(canvas, 'image/webp', OUTPUT_QUALITY);
    let outputMime = 'image/webp';
    let ext = '.webp';

    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', OUTPUT_QUALITY);
      outputMime = 'image/jpeg';
      ext = '.jpg';
    }

    if (!blob || (scale === 1 && blob.size >= file.size)) {
      return {
        file,
        originalBytes: file.size,
        compressedBytes: file.size,
        width: targetWidth,
        height: targetHeight,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'product-image';
    const compressedFile = new File([blob], `${baseName}${ext}`, {
      type: outputMime,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalBytes: file.size,
      compressedBytes: compressedFile.size,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    source.cleanup();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
