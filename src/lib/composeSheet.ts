import type { Frame, Settings, Transform } from '../types';
import { getImage } from './imageCache';

export interface Sheet {
  canvas: HTMLCanvasElement;
  frameCount: number; // enabled frames with an image
  cellWidth: number;
  cellHeight: number;
  gap: number;
}

/** Frames that actually become cells: enabled and carrying an image. */
export function sheetFrames(frames: Frame[]): Frame[] {
  return frames.filter((f) => f.enabled && f.image !== null);
}

export function sheetWidth(n: number, frameWidth: number, gap: number): number {
  return n <= 0 ? 0 : n * frameWidth + (n - 1) * gap;
}

/**
 * Paint one frame's image into the current context, origin at the cell's top-left.
 * Shared by the sheet and by the per-frame editor canvas so there is exactly one
 * rendering path (§1).
 */
export function drawFrameContent(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  t: Transform,
  frameWidth: number,
  frameHeight: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, frameWidth, frameHeight);
  ctx.clip();
  if (t.flipH) {
    ctx.translate(t.x * 2 + t.w, 0);
    ctx.scale(-1, 1);
  }
  if (t.flipV) {
    ctx.translate(0, t.y * 2 + t.h);
    ctx.scale(1, -1);
  }
  ctx.drawImage(img, t.x, t.y, t.w, t.h);
  ctx.restore();
}

export function composeSheet(frames: Frame[], settings: Settings): Sheet | null {
  const cells = sheetFrames(frames);
  const n = cells.length;
  if (n === 0) return null;

  const { frameWidth, frameHeight, gap, background } = settings;
  const canvas = document.createElement('canvas');
  canvas.width = sheetWidth(n, frameWidth, gap);
  canvas.height = frameHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  if (background !== null) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  cells.forEach((frame, i) => {
    const img = frame.image ? getImage(frame.image.dataUrl) : null;
    if (!img) return;
    ctx.save();
    ctx.translate(i * (frameWidth + gap), 0);
    drawFrameContent(ctx, img, frame.transform, frameWidth, frameHeight);
    ctx.restore();
  });

  return { canvas, frameCount: n, cellWidth: frameWidth, cellHeight: frameHeight, gap };
}
