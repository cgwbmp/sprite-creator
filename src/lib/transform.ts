import type { Transform } from '../types';

export type Corner = 'nw' | 'ne' | 'sw' | 'se';
export const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Scale to fit inside the cell, then centre. Integers only. */
export function fitTransform(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
  prev?: Transform,
): Transform {
  const nw = Math.max(1, naturalWidth);
  const nh = Math.max(1, naturalHeight);
  const scale = Math.min(frameWidth / nw, frameHeight / nh);
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));
  return {
    x: Math.round((frameWidth - w) / 2),
    y: Math.round((frameHeight - h) / 2),
    w,
    h,
    flipH: prev?.flipH ?? false,
    flipV: prev?.flipV ?? false,
  };
}

/** Centre the current w/h in the cell; size and flips unchanged. */
export function centerTransform(t: Transform, frameWidth: number, frameHeight: number): Transform {
  return {
    ...t,
    x: Math.round((frameWidth - t.w) / 2),
    y: Math.round((frameHeight - t.h) / 2),
  };
}

/** 100% scale, centred, flips cleared. */
export function resetTransform(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
): Transform {
  const w = Math.max(1, Math.round(naturalWidth));
  const h = Math.max(1, Math.round(naturalHeight));
  return {
    x: Math.round((frameWidth - w) / 2),
    y: Math.round((frameHeight - h) / 2),
    w,
    h,
    flipH: false,
    flipV: false,
  };
}

/** Snap every field to an integer. No subpixel transforms exist in this app. */
export function clampTransform(t: Transform): Transform {
  return {
    x: Math.round(t.x),
    y: Math.round(t.y),
    w: Math.max(1, Math.round(t.w)),
    h: Math.max(1, Math.round(t.h)),
    flipH: t.flipH,
    flipV: t.flipV,
  };
}

export function moveTransform(start: Transform, dx: number, dy: number): Transform {
  return { ...start, x: Math.round(start.x + dx), y: Math.round(start.y + dy) };
}

/**
 * Drag one corner; the opposite corner is the anchor. Minimum size 1×1.
 * When locked, the axis with the larger delta wins and the other is derived
 * from `ratio` (the image's natural w/h).
 */
export function resizeCorner(
  start: Transform,
  corner: Corner,
  dx: number,
  dy: number,
  lock: boolean,
  ratio: number,
): Transform {
  const left = start.x;
  const top = start.y;
  const right = start.x + start.w;
  const bottom = start.y + start.h;

  const draggingLeft = corner === 'nw' || corner === 'sw';
  const draggingTop = corner === 'nw' || corner === 'ne';

  const anchorX = draggingLeft ? right : left;
  const anchorY = draggingTop ? bottom : top;
  const cornerX = (draggingLeft ? left : right) + dx;
  const cornerY = (draggingTop ? top : bottom) + dy;

  // Signed extent, floored at 1: dragging a corner past its anchor collapses the
  // rect to the minimum instead of mirroring it through.
  let w = Math.max(1, Math.round(draggingLeft ? anchorX - cornerX : cornerX - anchorX));
  let h = Math.max(1, Math.round(draggingTop ? anchorY - cornerY : cornerY - anchorY));

  if (lock && ratio > 0) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      h = Math.max(1, Math.round(w / ratio));
    } else {
      w = Math.max(1, Math.round(h * ratio));
    }
  }

  // Keep the rect on the side of the anchor it started on: no flip-through.
  const x = draggingLeft ? anchorX - w : anchorX;
  const y = draggingTop ? anchorY - h : anchorY;

  return { ...start, x: Math.round(x), y: Math.round(y), w, h };
}

export function isInsideRect(t: Transform, px: number, py: number): boolean {
  return px >= t.x && px < t.x + t.w && py >= t.y && py < t.y + t.h;
}

export function cornerPoint(t: Transform, corner: Corner): { x: number; y: number } {
  return {
    x: corner === 'nw' || corner === 'sw' ? t.x : t.x + t.w,
    y: corner === 'nw' || corner === 'ne' ? t.y : t.y + t.h,
  };
}

/** §6.3: editor zoom so tiny frames stay manipulable. */
export function editorScale(frameWidth: number, frameHeight: number): number {
  return clamp(Math.round(320 / Math.max(frameWidth, frameHeight)), 1, 8);
}
