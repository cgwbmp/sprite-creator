import type { FrameImage } from '../types';
import { loadImage } from './imageCache';

export class ImageInputError extends Error {}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') resolve(result);
      else reject(new ImageInputError('could not read file'));
    };
    reader.onerror = () => reject(new ImageInputError('could not read file'));
    reader.readAsDataURL(blob);
  });
}

/**
 * File | Blob → data URL → decoded <img> (cached) → FrameImage.
 * Throws ImageInputError with a toast-ready message.
 */
export async function fileToFrameImage(file: File | Blob): Promise<FrameImage> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new ImageInputError('not an image');
  }
  const dataUrl = await readAsDataUrl(file);
  let img: HTMLImageElement;
  try {
    img = await loadImage(dataUrl);
  } catch {
    throw new ImageInputError('could not decode image');
  }
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;
  if (!naturalWidth || !naturalHeight) {
    throw new ImageInputError('could not decode image');
  }
  return {
    dataUrl,
    naturalWidth,
    naturalHeight,
    fileName: file instanceof File ? file.name : null,
  };
}

/** First image item on the clipboard, or null. */
export function imageFromClipboard(e: ClipboardEvent): File | Blob | null {
  const data = e.clipboardData;
  if (!data) return null;
  const items = data.items;
  if (items) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }
  const files = data.files;
  if (files && files.length > 0 && files[0].type.startsWith('image/')) return files[0];
  return null;
}

/** Image files from a drop, in order. */
export function imagesFromDrop(dt: DataTransfer | null): File[] {
  if (!dt || !dt.files) return [];
  return Array.from(dt.files).filter((f) => f.type.startsWith('image/'));
}
