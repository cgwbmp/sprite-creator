import type { Frame, ProjectState, Settings, Transform } from '../types';

export const defaultSettings: Settings = {
  frameWidth: 32,
  frameHeight: 32,
  gap: 0,
  fps: 8,
  background: null,
};

/** Static ranges from §6.5. Capacity (§7.1) narrows WIDTH and GAP further at runtime. */
export const SETTING_RANGE = {
  frameWidth: { min: 1, max: 512 },
  frameHeight: { min: 1, max: 512 },
  gap: { min: 0, max: 64 },
  fps: { min: 1, max: 60 },
} as const;

export const emptyTransform: Transform = { x: 0, y: 0, w: 0, h: 0, flipH: false, flipV: false };

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `f${Math.floor(Math.random() * 1e9).toString(36)}${Date.now().toString(36)}`;
}

export function newFrame(): Frame {
  return {
    id: newId(),
    image: null,
    transform: { ...emptyTransform },
    enabled: true,
    lockAspect: true,
  };
}

export function initialProject(): ProjectState {
  return { version: 1, settings: { ...defaultSettings }, frames: [] };
}

/** True when there is nothing worth resetting (§6.6 disabled state). */
export function isPristine(state: ProjectState): boolean {
  if (state.frames.length > 0) return false;
  const s = state.settings;
  const d = defaultSettings;
  return (
    s.frameWidth === d.frameWidth &&
    s.frameHeight === d.frameHeight &&
    s.gap === d.gap &&
    s.fps === d.fps &&
    s.background === d.background
  );
}
