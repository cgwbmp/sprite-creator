import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Settings } from '../types';
import type { Sheet } from '../lib/composeSheet';
import type { Animation } from '../lib/useAnimation';
import { Button } from './ui/Button';
import '../styles/preview.css';

export type Zoom = 1 | 2 | 4 | 'auto';
const ZOOMS: Zoom[] = [1, 2, 4, 'auto'];

interface Props {
  sheet: Sheet | null;
  settings: Settings;
  animation: Animation;
  canvasRef: RefObject<HTMLCanvasElement>;
}

export function Preview({ sheet, settings, animation, canvasRef }: Props) {
  const [zoom, setZoom] = useState<Zoom>('auto');
  const [autoScale, setAutoScale] = useState(1);
  const boxRef = useRef<HTMLDivElement>(null);

  const { frameWidth: fw, frameHeight: fh } = settings;
  const empty = !sheet || animation.count === 0;

  // AUTO: largest integer scale that fits the preview well.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const rect = box.getBoundingClientRect();
      const s = Math.floor(Math.min((rect.width - 16) / fw, (rect.height - 16) / fh));
      setAutoScale(Math.max(1, Number.isFinite(s) ? s : 1));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [fw, fh]);

  const scale = zoom === 'auto' ? autoScale : zoom;

  // Never resume playback into an empty sheet.
  useEffect(() => {
    if (empty && animation.playing) animation.stop();
  }, [empty, animation]);

  return (
    <section className="preview" aria-label="animation preview">
      <div
        className={`preview__well${settings.background === null ? ' checker' : ''}`}
        ref={boxRef}
        style={settings.background !== null ? { background: settings.background } : undefined}
      >
        {empty ? <span className="preview__empty dim">no frames</span> : null}
        <canvas
          ref={canvasRef}
          className="preview__canvas"
          width={fw}
          height={fh}
          style={{
            width: fw * scale,
            height: fh * scale,
            display: empty ? 'none' : 'block',
          }}
        />
      </div>

      <div className="preview__bar">
        <Button
          variant="primary"
          onClick={animation.toggle}
          disabled={empty}
          aria-label={animation.playing ? 'pause' : 'play'}
        >
          {animation.playing ? 'pause' : 'play'}
        </Button>
        <span className="preview__counter dim">
          {empty ? '—' : `frame ${animation.index + 1}/${animation.count}`}
        </span>
      </div>

      <div className="preview__bar">
        <span className="dim">zoom</span>
        {ZOOMS.map((z) => (
          <Button
            key={String(z)}
            compact
            active={zoom === z}
            aria-pressed={zoom === z}
            onClick={() => setZoom(z)}
          >
            {z === 'auto' ? 'auto' : `${z}x`}
          </Button>
        ))}
        <span className="dim">×{scale}</span>
      </div>
    </section>
  );
}
