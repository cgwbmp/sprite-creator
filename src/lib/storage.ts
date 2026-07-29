import { useEffect, useRef, useState } from 'react';
import type { Frame, ProjectState, Settings, Transform } from '../types';
import { defaultSettings, SETTING_RANGE, newId } from '../store/defaults';
import { clamp } from './transform';

export const STORAGE_KEY = 'spriteCreator.project.v1';
const DEBOUNCE_MS = 600;
/** Below this the payload size readout stays hidden (§10). */
export const SIZE_READOUT_THRESHOLD = 2 * 1024 * 1024;
export const APPROX_QUOTA = 5 * 1024 * 1024;

export type SaveResult =
  | { ok: true; size: number }
  | { ok: false; reason: 'quota' | 'unavailable'; size: number };

let storageAvailable: boolean | null = null;

export function isStorageAvailable(): boolean {
  if (storageAvailable !== null) return storageAvailable;
  try {
    const probe = '__spriteCreator_probe__';
    sessionStorage.setItem(probe, '1');
    sessionStorage.removeItem(probe);
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  return storageAvailable;
}

/* ------------------------------------------------------------------ *
 * Drag lock — autosave is skipped while a transform drag is running.
 * ------------------------------------------------------------------ */
let dragging = false;
export function setDragging(value: boolean): void {
  dragging = value;
}
export function isDragging(): boolean {
  return dragging;
}

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function clampSettings(raw: unknown): Settings {
  const s = (raw ?? {}) as Partial<Settings>;
  const bg = s.background;
  return {
    frameWidth: clamp(
      Math.round(num(s.frameWidth, defaultSettings.frameWidth)),
      SETTING_RANGE.frameWidth.min,
      SETTING_RANGE.frameWidth.max,
    ),
    frameHeight: clamp(
      Math.round(num(s.frameHeight, defaultSettings.frameHeight)),
      SETTING_RANGE.frameHeight.min,
      SETTING_RANGE.frameHeight.max,
    ),
    gap: clamp(Math.round(num(s.gap, defaultSettings.gap)), SETTING_RANGE.gap.min, SETTING_RANGE.gap.max),
    fps: clamp(Math.round(num(s.fps, defaultSettings.fps)), SETTING_RANGE.fps.min, SETTING_RANGE.fps.max),
    background: typeof bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(bg) ? bg.toLowerCase() : null,
  };
}

function validTransform(raw: unknown): Transform {
  const t = (raw ?? {}) as Partial<Transform>;
  return {
    x: Math.round(num(t.x, 0)),
    y: Math.round(num(t.y, 0)),
    w: Math.max(1, Math.round(num(t.w, 1))),
    h: Math.max(1, Math.round(num(t.h, 1))),
    flipH: t.flipH === true,
    flipV: t.flipV === true,
  };
}

/** Malformed frames are dropped; frames with a malformed image become empty frames. */
function validFrame(raw: unknown): Frame | null {
  if (!raw || typeof raw !== 'object') return null;
  const f = raw as Partial<Frame>;
  const id = typeof f.id === 'string' && f.id.length > 0 ? f.id : newId();
  const enabled = f.enabled !== false;
  const lockAspect = f.lockAspect !== false;

  const img = f.image;
  if (
    img &&
    typeof img === 'object' &&
    typeof img.dataUrl === 'string' &&
    img.dataUrl.startsWith('data:image/') &&
    Number.isFinite(img.naturalWidth) &&
    Number.isFinite(img.naturalHeight) &&
    img.naturalWidth > 0 &&
    img.naturalHeight > 0
  ) {
    return {
      id,
      enabled,
      lockAspect,
      image: {
        dataUrl: img.dataUrl,
        naturalWidth: Math.round(img.naturalWidth),
        naturalHeight: Math.round(img.naturalHeight),
        fileName: typeof img.fileName === 'string' ? img.fileName : null,
      },
      transform: validTransform(f.transform),
    };
  }

  return {
    id,
    enabled,
    lockAspect,
    image: null,
    transform: { x: 0, y: 0, w: 0, h: 0, flipH: false, flipV: false },
  };
}

export function parseProject(json: string): ProjectState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<ProjectState>;
  if (p.version !== 1) return null;
  const frames = Array.isArray(p.frames)
    ? (p.frames.map(validFrame).filter(Boolean) as Frame[])
    : [];
  return { version: 1, settings: clampSettings(p.settings), frames };
}

/* ------------------------------------------------------------------ *
 * Read / write
 * ------------------------------------------------------------------ */

export function loadProject(): ProjectState | null {
  if (!isStorageAvailable()) return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? parseProject(raw) : null;
  } catch {
    return null;
  }
}

export function serialize(state: ProjectState): string {
  return JSON.stringify(state);
}

export function saveProject(state: ProjectState): SaveResult {
  const payload = serialize(state);
  const size = payload.length;
  if (!isStorageAvailable()) return { ok: false, reason: 'unavailable', size };
  try {
    sessionStorage.setItem(STORAGE_KEY, payload);
    return { ok: true, size };
  } catch {
    // Deliberately do NOT clear: the last good save stays as a fallback.
    return { ok: false, reason: 'quota', size };
  }
}

export function clearProject(): void {
  if (!isStorageAvailable()) return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)}MB`;
  if (n >= 1024) return `${Math.round(n / 1024)}KB`;
  return `${n}B`;
}

/* ------------------------------------------------------------------ *
 * Autosave hook
 * ------------------------------------------------------------------ */

export interface AutosaveStatus {
  size: number;
  quotaExceeded: boolean;
  unavailable: boolean;
}

export interface Autosave extends AutosaveStatus {
  /** Cancel a pending flush so a reset can't be resurrected by an in-flight timer. */
  cancelPending: () => void;
  clearQuotaWarning: () => void;
}

export function useAutosave(state: ProjectState, enabled: boolean): Autosave {
  const [status, setStatus] = useState<AutosaveStatus>({
    size: 0,
    quotaExceeded: false,
    unavailable: !isStorageAvailable(),
  });

  const timer = useRef<number | null>(null);
  /** Size of the payload that last hit the quota; retries resume below it. */
  const blockedAbove = useRef<number>(Infinity);

  const cancelPending = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => {
    if (!enabled || !isStorageAvailable()) return;
    cancelPending();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (isDragging()) return; // a drag is mid-flight; the next edit will save
      const payload = serialize(state);
      // Stop retrying until the payload shrinks below the size that failed.
      if (payload.length >= blockedAbove.current) {
        setStatus((s) => ({ ...s, size: payload.length }));
        return;
      }
      const result = saveProject(state);
      if (result.ok) {
        blockedAbove.current = Infinity;
        setStatus({ size: result.size, quotaExceeded: false, unavailable: false });
      } else if (result.reason === 'quota') {
        blockedAbove.current = result.size;
        setStatus({ size: result.size, quotaExceeded: true, unavailable: false });
      } else {
        setStatus({ size: result.size, quotaExceeded: false, unavailable: true });
      }
    }, DEBOUNCE_MS);

    return cancelPending;
  }, [state, enabled]);

  return {
    ...status,
    cancelPending,
    clearQuotaWarning: () => {
      blockedAbove.current = Infinity;
      setStatus((s) => ({ ...s, quotaExceeded: false, size: 0 }));
    },
  };
}
