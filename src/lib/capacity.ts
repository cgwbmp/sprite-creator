import type { Frame, Settings } from '../types';
import { clamp } from './transform';

export const MAX_SHEET_WIDTH = 16384; // hard ceiling (smallest desktop max canvas dimension)
export const WARN_RATIO = 0.85; // amber zone starts here (13 927px)

export interface Capacity {
  used: number; // width of nProspective cells
  max: number; // MAX_SHEET_WIDTH
  frames: number; // nProspective
  maxFrames: number;
  canAdd: boolean;
  warning: boolean;
  full: boolean;
}

/** Width of k cells laid out in a row (zero for k === 0). */
export function cellsWidth(k: number, frameWidth: number, gap: number): number {
  return k <= 0 ? 0 : k * frameWidth + (k - 1) * gap;
}

/**
 * Prospective count: every enabled frame, empty ones included. An empty canvas is
 * a promise of a cell, so the guard is pessimistic on purpose (§7.1).
 */
export function prospectiveCount(frames: Frame[]): number {
  return frames.reduce((n, f) => (f.enabled ? n + 1 : n), 0);
}

export function capacity(frames: Frame[], settings: Settings): Capacity {
  const { frameWidth, gap } = settings;
  const n = prospectiveCount(frames);
  const used = cellsWidth(n, frameWidth, gap);
  const maxFrames = Math.max(0, Math.floor((MAX_SHEET_WIDTH + gap) / (frameWidth + gap)));
  const full = n >= maxFrames;
  return {
    used,
    max: MAX_SHEET_WIDTH,
    frames: n,
    maxFrames,
    canAdd: n < maxFrames,
    warning: !full && used >= MAX_SHEET_WIDTH * WARN_RATIO,
    full,
  };
}

/** Largest legal WIDTH given k prospective cells at the current gap. */
export function maxFrameWidth(k: number, gap: number): number {
  const cells = Math.max(1, k);
  return clamp(Math.floor((MAX_SHEET_WIDTH - (cells - 1) * gap) / cells), 1, 512);
}

/** Largest legal GAP given k prospective cells at the current width. */
export function maxGap(k: number, frameWidth: number): number {
  if (k < 2) return 64;
  return clamp(Math.floor((MAX_SHEET_WIDTH - k * frameWidth) / (k - 1)), 0, 64);
}

/** 14208 → "14 208" */
export function groupDigits(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
