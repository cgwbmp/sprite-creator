import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Sheet } from './composeSheet';

export interface Animation {
  playing: boolean;
  index: number; // 0-based, among enabled frames with an image
  count: number;
  toggle: () => void;
  stop: () => void;
}

/**
 * rAF loop with a time accumulator (§8). Playback blits from the composed sheet,
 * never from the source images, so preview and export can never drift apart.
 */
export function useAnimation(
  sheet: Sheet | null,
  fps: number,
  canvasRef: RefObject<HTMLCanvasElement | null>,
): Animation {
  const count = sheet?.frameCount ?? 0;

  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);

  const indexRef = useRef(0);
  const fpsRef = useRef(fps);
  const countRef = useRef(count);
  fpsRef.current = fps;
  countRef.current = count;

  // Keep the index inside the (possibly shrunken) frame range.
  const safeIndex = count > 0 ? index % count : 0;
  if (indexRef.current !== safeIndex) indexRef.current = safeIndex;
  if (index !== safeIndex) {
    // Rendering-phase correction; cheap and avoids a flash of the stale index.
    setIndex(safeIndex);
  }

  const blit = useCallback(
    (i: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (!sheet || sheet.frameCount === 0) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const { cellWidth: fw, cellHeight: fh, gap } = sheet;
      if (canvas.width !== fw) canvas.width = fw;
      if (canvas.height !== fh) canvas.height = fh;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, fw, fh);
      // The sheet already carries the background when one is set — never fill here.
      ctx.drawImage(sheet.canvas, i * (fw + gap), 0, fw, fh, 0, 0, fw, fh);
    },
    [sheet, canvasRef],
  );

  // Repaint on every edit and on index change (covers the paused state too).
  useEffect(() => {
    blit(safeIndex);
  }, [blit, safeIndex]);

  useEffect(() => {
    if (!playing || count === 0) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const n = countRef.current;
      if (n === 0) return;
      const interval = 1000 / fpsRef.current;
      acc += now - last;
      last = now;
      // A backgrounded tab must not burn a catch-up spin on return.
      if (acc > 5 * interval) acc = 5 * interval;
      let i = indexRef.current;
      let changed = false;
      while (acc >= interval) {
        acc -= interval;
        i = (i + 1) % n;
        changed = true;
      }
      if (changed) {
        indexRef.current = i;
        setIndex(i);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // fps deliberately absent: a speed change applies from the next tick, no restart.
  }, [playing, count === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(() => setPlaying((p) => !p), []);
  const stop = useCallback(() => setPlaying(false), []);

  return { playing: playing && count > 0, index: safeIndex, count, toggle, stop };
}
