import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { Frame, Settings, Transform } from '../types';
import { getImage, loadImage } from '../lib/imageCache';
import { drawFrameContent } from '../lib/composeSheet';
import {
  CORNERS,
  clamp,
  clampTransform,
  cornerPoint,
  editorScale,
  isInsideRect,
  moveTransform,
  resizeCorner,
  type Corner,
} from '../lib/transform';
import { setDragging } from '../lib/storage';
import '../styles/frame-canvas.css';

interface Props {
  frame: Frame;
  settings: Settings;
  onTransform: (t: Transform) => void;
}

type Drag =
  | { kind: 'move'; startX: number; startY: number; start: Transform }
  | { kind: 'resize'; corner: Corner; startX: number; startY: number; start: Transform };

export function FrameCanvas({ frame, settings, onTransform }: Props) {
  const { frameWidth: fw, frameHeight: fh } = settings;
  const scale = editorScale(fw, fh);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rectRef = useRef<HTMLDivElement>(null);
  const handleRefs = useRef<Partial<Record<Corner, HTMLSpanElement | null>>>({});
  const readoutRef = useRef<HTMLSpanElement>(null);
  const drag = useRef<Drag | null>(null);
  const draft = useRef<Transform>(frame.transform);
  const shiftDown = useRef(false);

  draft.current = drag.current ? draft.current : frame.transform;

  const image = frame.image;

  const paint = useCallback(
    (t: Transform) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, fw, fh);
      if (settings.background !== null) {
        ctx.fillStyle = settings.background;
        ctx.fillRect(0, 0, fw, fh);
      }
      const img = image ? getImage(image.dataUrl) : null;
      if (img) drawFrameContent(ctx, img, t, fw, fh);
    },
    [fw, fh, settings.background, image],
  );

  const syncOverlay = useCallback(
    (t: Transform) => {
      const box = rectRef.current;
      if (box) {
        box.style.left = `${t.x * scale}px`;
        box.style.top = `${t.y * scale}px`;
        box.style.width = `${t.w * scale}px`;
        box.style.height = `${t.h * scale}px`;
      }
      // Handles ride the stage, not the rect: a corner that sits outside the frame
      // slides along the edge instead of being clipped away.
      for (const corner of CORNERS) {
        const el = handleRefs.current[corner];
        if (!el) continue;
        const p = cornerPoint(t, corner);
        el.style.left = `${clamp(p.x * scale, 0, fw * scale)}px`;
        el.style.top = `${clamp(p.y * scale, 0, fh * scale)}px`;
      }
      const readout = readoutRef.current;
      if (readout && image) {
        const pct = Math.round((t.w / Math.max(1, image.naturalWidth)) * 100);
        readout.textContent = `${t.w}×${t.h} @ ${pct}%`;
      }
    },
    [scale, image, fw, fh],
  );

  // Repaint on any state change. Decode-on-demand covers a cold cache.
  // A live drag owns the canvas; committed state repaints on pointerup.
  useEffect(() => {
    if (drag.current) return;
    paint(frame.transform);
    syncOverlay(frame.transform);
    if (image && !getImage(image.dataUrl)) {
      let alive = true;
      loadImage(image.dataUrl)
        .then(() => {
          if (alive) paint(frame.transform);
        })
        .catch(() => {
          /* rehydrate already downgraded broken images to empty frames */
        });
      return () => {
        alive = false;
      };
    }
  }, [paint, syncOverlay, frame.transform, image]);

  const applyDraft = useCallback(
    (e: PointerEvent | ReactPointerEvent) => {
      const d = drag.current;
      const canvas = canvasRef.current;
      if (!d || !canvas || !image) return;
      const dx = Math.round((e.clientX - d.startX) / scale);
      const dy = Math.round((e.clientY - d.startY) / scale);

      let next: Transform;
      if (d.kind === 'move') {
        next = moveTransform(d.start, dx, dy);
      } else {
        // Shift inverts the current lock state mid-drag.
        const lock = shiftDown.current ? !frame.lockAspect : frame.lockAspect;
        const ratio = image.naturalWidth / Math.max(1, image.naturalHeight);
        next = resizeCorner(d.start, d.corner, dx, dy, lock, ratio);
      }
      next = clampTransform(next);
      draft.current = next;
      paint(next);
      syncOverlay(next);
    },
    [scale, image, frame.lockAspect, paint, syncOverlay],
  );

  const endDrag = useCallback(
    (commit: boolean) => {
      if (!drag.current) return;
      const final = draft.current;
      drag.current = null;
      setDragging(false);
      if (commit) {
        onTransform(final);
      } else {
        draft.current = frame.transform;
        paint(frame.transform);
        syncOverlay(frame.transform);
      }
    },
    [onTransform, frame.transform, paint, syncOverlay],
  );

  // Window-level listeners only exist while dragging.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!drag.current) return;
      shiftDown.current = e.shiftKey;
      applyDraft(e);
    };
    const onUp = () => endDrag(true);
    const onKey = (e: KeyboardEvent) => {
      if (!drag.current) return;
      if (e.key === 'Shift') {
        shiftDown.current = true;
        return;
      }
      if (e.key === 'Escape') endDrag(false);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftDown.current = false;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [applyDraft, endDrag]);

  const startDrag = (e: ReactPointerEvent, kind: 'move' | Corner) => {
    if (!image) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Non-capturable pointer: the window-level listeners below still carry the drag.
    }
    shiftDown.current = e.shiftKey;
    const start = { ...frame.transform };
    draft.current = start;
    drag.current =
      kind === 'move'
        ? { kind: 'move', startX: e.clientX, startY: e.clientY, start }
        : { kind: 'resize', corner: kind, startX: e.clientX, startY: e.clientY, start };
    setDragging(true);
  };

  const onCanvasPointerDown = (e: ReactPointerEvent) => {
    if (!image) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) / scale;
    const py = (e.clientY - rect.top) / scale;
    if (!isInsideRect(frame.transform, px, py)) return;
    startDrag(e, 'move');
  };

  const t = frame.transform;
  const pct = image ? Math.round((t.w / Math.max(1, image.naturalWidth)) * 100) : 0;

  return (
    <div className="fcanvas">
      <div
        className={`fcanvas__stage${settings.background === null ? ' checker' : ''}`}
        style={{ width: fw * scale, height: fh * scale }}
        onPointerDown={onCanvasPointerDown}
      >
        <canvas
          ref={canvasRef}
          width={fw}
          height={fh}
          style={{ width: fw * scale, height: fh * scale }}
        />
        {image ? (
          <>
            <div
              ref={rectRef}
              className="fcanvas__rect"
              style={{
                left: t.x * scale,
                top: t.y * scale,
                width: t.w * scale,
                height: t.h * scale,
              }}
            />
            {CORNERS.map((corner) => {
              const p = cornerPoint(t, corner);
              return (
                <span
                  key={corner}
                  ref={(el) => {
                    handleRefs.current[corner] = el;
                  }}
                  className={`fcanvas__handle fcanvas__handle--${corner}`}
                  style={{
                    left: clamp(p.x * scale, 0, fw * scale),
                    top: clamp(p.y * scale, 0, fh * scale),
                  }}
                  onPointerDown={(e) => startDrag(e, corner)}
                />
              );
            })}
          </>
        ) : null}
      </div>
      <span className="fcanvas__readout dim" ref={readoutRef}>
        {image ? `${t.w}×${t.h} @ ${pct}%` : ''}
      </span>
    </div>
  );
}
