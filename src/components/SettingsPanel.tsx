import type { Settings } from '../types';
import { useDispatch } from '../store/context';
import { SETTING_RANGE } from '../store/defaults';
import { groupDigits, maxFrameWidth, maxGap, type Capacity } from '../lib/capacity';
import { sheetWidth } from '../lib/composeSheet';
import { formatBytes, SIZE_READOUT_THRESHOLD, APPROX_QUOTA } from '../lib/storage';
import { NumberInput } from './ui/NumberInput';
import { Checkbox } from './ui/Checkbox';
import '../styles/settings.css';

interface Props {
  settings: Settings;
  cap: Capacity;
  /** Enabled frames that actually carry an image. */
  sheetFrameCount: number;
  autosaveSize: number;
}

export function SettingsPanel({ settings, cap, sheetFrameCount, autosaveSize }: Props) {
  const dispatch = useDispatch();
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    dispatch({ type: 'setSetting', key, value });

  const widthMax = maxFrameWidth(cap.frames, settings.gap);
  const gapMax = maxGap(cap.frames, settings.frameWidth);
  const width = sheetWidth(sheetFrameCount, settings.frameWidth, settings.gap);

  return (
    <section className="settings" aria-label="settings">
      <h2 className="settings__title">settings:</h2>

      <NumberInput
        label="width"
        unit="px"
        value={settings.frameWidth}
        min={SETTING_RANGE.frameWidth.min}
        max={widthMax}
        hardMax={SETTING_RANGE.frameWidth.max}
        onChange={(v) => set('frameWidth', v)}
      />
      <NumberInput
        label="height"
        unit="px"
        value={settings.frameHeight}
        min={SETTING_RANGE.frameHeight.min}
        max={SETTING_RANGE.frameHeight.max}
        onChange={(v) => set('frameHeight', v)}
      />
      <NumberInput
        label="gap"
        unit="px"
        value={settings.gap}
        min={SETTING_RANGE.gap.min}
        max={gapMax}
        hardMax={SETTING_RANGE.gap.max}
        onChange={(v) => set('gap', v)}
      />
      <NumberInput
        label="speed"
        unit="fps"
        value={settings.fps}
        min={SETTING_RANGE.fps.min}
        max={SETTING_RANGE.fps.max}
        onChange={(v) => set('fps', v)}
      />

      <div className="settings__bg">
        <span className="settings__label">bg</span>
        <input
          type="color"
          className="settings__color"
          aria-label="background colour"
          value={settings.background ?? '#000000'}
          disabled={settings.background === null}
          onChange={(e) => set('background', e.target.value)}
        />
        <Checkbox
          label="transparent"
          checked={settings.background === null}
          onChange={(checked) => set('background', checked ? null : '#000000')}
        />
      </div>

      <dl className="settings__readout">
        <div>
          <dt>sheet</dt>
          <dd>
            {sheetFrameCount === 0
              ? '—'
              : `${groupDigits(width)} × ${settings.frameHeight} px`}
          </dd>
        </div>
        <div>
          <dt>frames</dt>
          <dd>
            {cap.frames} / {cap.maxFrames}
          </dd>
        </div>
      </dl>

      {autosaveSize > SIZE_READOUT_THRESHOLD ? (
        <p className="settings__autosave dim">
          autosave {formatBytes(autosaveSize)} / ~{formatBytes(APPROX_QUOTA)}
        </p>
      ) : null}
    </section>
  );
}
