import { useEffect, useId, useRef, useState } from 'react';
import { clamp } from '../../lib/transform';
import '../../styles/number-input.css';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Static ceiling from §6.5, shown as `MAX n` when capacity narrows below it. */
  hardMax?: number;
  unit?: string;
  onChange: (value: number) => void;
}

export function NumberInput({ label, value, min, max, hardMax, unit, onChange }: Props) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<number | null>(null);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(String(value));
  }, [value]);

  useEffect(
    () => () => {
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    },
    [],
  );

  const doFlash = () => {
    setFlash(false);
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    // Restart the stepped animation on a fresh frame.
    requestAnimationFrame(() => setFlash(true));
    flashTimer.current = window.setTimeout(() => setFlash(false), 400);
  };

  const commit = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return;
    const next = clamp(parsed, min, max);
    if (next !== parsed) doFlash();
    if (next !== value) onChange(next);
  };

  const step = (delta: number) => {
    const next = clamp(value + delta, min, max);
    if (next !== value + delta) doFlash();
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  const clampedBelowHard = hardMax !== undefined && max < hardMax;

  return (
    <div className={`num${flash ? ' is-flash' : ''}`}>
      <label className="num__label" htmlFor={id}>
        {label}
      </label>
      <div className="num__field">
        <input
          id={id}
          className="num__input"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={draft}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(e) => {
            setDraft(e.target.value);
            commit(e.target.value);
          }}
          onBlur={() => {
            focused.current = false;
            const parsed = Number.parseInt(draft, 10);
            if (!Number.isFinite(parsed)) {
              setDraft(String(value)); // empty / NaN reverts to the last valid value
              return;
            }
            const next = clamp(parsed, min, max);
            if (next !== parsed) doFlash();
            setDraft(String(next));
            if (next !== value) onChange(next);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
        <span className="num__steppers">
          <button
            type="button"
            className="num__step"
            aria-label={`increase ${label}`}
            tabIndex={-1}
            disabled={value >= max}
            onClick={() => step(1)}
          >
            ▲
          </button>
          <button
            type="button"
            className="num__step"
            aria-label={`decrease ${label}`}
            tabIndex={-1}
            disabled={value <= min}
            onClick={() => step(-1)}
          >
            ▼
          </button>
        </span>
      </div>
      {unit ? <span className="num__unit">{unit}</span> : null}
      {clampedBelowHard ? <span className="num__max">max {max}</span> : null}
    </div>
  );
}
