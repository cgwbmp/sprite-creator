/** Destination rect of the image inside the frame cell, in frame-local pixels.
 *  May be negative / oversized — the frame clips it. All values integers. */
export interface Transform {
  x: number;
  y: number;
  w: number;
  h: number;
  flipH: boolean;
  flipV: boolean;
}

export interface FrameImage {
  /** Persisted source. PNG/JPEG/WebP/GIF(first frame) data URL. */
  dataUrl: string;
  /** Intrinsic pixel size of the decoded image, cached for fit/reset math. */
  naturalWidth: number;
  naturalHeight: number;
  fileName: string | null;
}

export interface Frame {
  id: string;              // crypto.randomUUID()
  image: FrameImage | null;
  transform: Transform;    // meaningless while image === null
  enabled: boolean;        // false = excluded from sheet + playback, stays in list
  lockAspect: boolean;     // per-frame resize preference
}

export interface Settings {
  frameWidth: number;      // 1..512, default 32
  frameHeight: number;     // 1..512, default 32
  gap: number;             // 0..64,  default 0
  fps: number;             // 1..60,  default 8
  /** null = transparent (checkerboard in UI, alpha in export). */
  background: string | null; // '#rrggbb' when set
}

export interface ProjectState {
  version: 1;
  settings: Settings;
  frames: Frame[];
}
