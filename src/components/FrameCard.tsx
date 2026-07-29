import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Frame, Settings } from '../types';
import { useDispatch } from '../store/context';
import { imagesFromDrop } from '../lib/imageInput';
import { centerTransform, fitTransform, resetTransform } from '../lib/transform';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { FrameCanvas } from './FrameCanvas';
import { DropZone } from './DropZone';
import '../styles/frame-card.css';

interface Props {
  frame: Frame;
  index: number;
  total: number;
  settings: Settings;
  selected: boolean;
  canDuplicate: boolean;
  isDragging: boolean;
  onSelect: () => void;
  onInsertFiles: (frameId: string, files: File[]) => void;
  onToggleEnabled: (frame: Frame) => void;
  onHandlePointerDown: (e: ReactPointerEvent, index: number) => void;
  onHandleKeyDown: (e: ReactKeyboardEvent, index: number) => void;
}

export function FrameCard({
  frame,
  index,
  total,
  settings,
  selected,
  canDuplicate,
  isDragging,
  onSelect,
  onInsertFiles,
  onToggleEnabled,
  onHandlePointerDown,
  onHandleKeyDown,
}: Props) {
  const dispatch = useDispatch();
  const [dropActive, setDropActive] = useState(false);
  const dragDepth = useRef(0);

  const image = frame.image;
  const number = String(index + 1).padStart(2, '0');
  const limitMessage = 'sheet limit reached (16384px)';

  const classes = [
    'card',
    selected ? 'is-selected' : '',
    frame.enabled ? '' : 'is-disabled',
    dropActive ? 'is-drop' : '',
    isDragging ? 'is-dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      onPointerDown={onSelect}
      onFocusCapture={onSelect}
      onDragEnter={(e) => {
        e.preventDefault();
        dragDepth.current += 1;
        setDropActive(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDropActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDropActive(false);
        const files = imagesFromDrop(e.dataTransfer);
        onSelect();
        if (files.length) onInsertFiles(frame.id, files);
        else onInsertFiles(frame.id, []); // surfaces "not an image"
      }}
    >
      <div className="card__gutter">
        <button
          type="button"
          className="card__handle"
          aria-label={`reorder frame ${index + 1} of ${total}, use arrow keys`}
          onPointerDown={(e) => onHandlePointerDown(e, index)}
          onKeyDown={(e) => onHandleKeyDown(e, index)}
        >
          ⠿
        </button>
        <span className="card__number">{number}</span>
        <button
          type="button"
          className={`card__eye${frame.enabled ? '' : ' is-off'}`}
          aria-label={frame.enabled ? `disable frame ${index + 1}` : `enable frame ${index + 1}`}
          aria-pressed={frame.enabled}
          onClick={() => onToggleEnabled(frame)}
        >
          {frame.enabled ? '👁' : '⊘'}
        </button>
      </div>

      <div className="card__stage">
        {image ? (
          <FrameCanvas
            frame={frame}
            settings={settings}
            onTransform={(t) => dispatch({ type: 'setTransform', id: frame.id, transform: t })}
          />
        ) : (
          <DropZone
            frameWidth={settings.frameWidth}
            frameHeight={settings.frameHeight}
            onFiles={(files) => onInsertFiles(frame.id, files)}
          />
        )}
      </div>

      <div className="card__controls">
        {!frame.enabled ? <span className="card__badge">skipped</span> : null}

        <div className="card__row">
          <Button
            compact
            disabled={!image}
            onClick={() => {
              if (!image) return;
              dispatch({
                type: 'setTransform',
                id: frame.id,
                transform: fitTransform(
                  image.naturalWidth,
                  image.naturalHeight,
                  settings.frameWidth,
                  settings.frameHeight,
                  frame.transform,
                ),
              });
            }}
          >
            fit
          </Button>
          <Button
            compact
            disabled={!image}
            onClick={() =>
              dispatch({
                type: 'setTransform',
                id: frame.id,
                transform: centerTransform(
                  frame.transform,
                  settings.frameWidth,
                  settings.frameHeight,
                ),
              })
            }
          >
            cen
          </Button>
          <Button
            compact
            disabled={!image}
            onClick={() => {
              if (!image) return;
              dispatch({
                type: 'setTransform',
                id: frame.id,
                transform: resetTransform(
                  image.naturalWidth,
                  image.naturalHeight,
                  settings.frameWidth,
                  settings.frameHeight,
                ),
              });
            }}
          >
            rst
          </Button>
        </div>

        <div className="card__row">
          <Button
            compact
            active={frame.transform.flipH}
            disabled={!image}
            aria-pressed={frame.transform.flipH}
            onClick={() =>
              dispatch({
                type: 'setTransform',
                id: frame.id,
                transform: { ...frame.transform, flipH: !frame.transform.flipH },
              })
            }
          >
            flip h
          </Button>
          <Button
            compact
            active={frame.transform.flipV}
            disabled={!image}
            aria-pressed={frame.transform.flipV}
            onClick={() =>
              dispatch({
                type: 'setTransform',
                id: frame.id,
                transform: { ...frame.transform, flipV: !frame.transform.flipV },
              })
            }
          >
            flip v
          </Button>
        </div>

        <div className="card__row">
          <Button
            compact
            variant="danger"
            aria-label={`remove frame ${index + 1}`}
            onClick={() => dispatch({ type: 'removeFrame', id: frame.id })}
          >
            del
          </Button>
          <Button
            compact
            disabled={!canDuplicate}
            title={canDuplicate ? undefined : limitMessage}
            aria-label={`duplicate frame ${index + 1}`}
            onClick={() => dispatch({ type: 'duplicateFrame', id: frame.id })}
          >
            dup
          </Button>
          {image ? (
            <Button
              compact
              variant="ghost"
              aria-label={`clear image from frame ${index + 1}`}
              onClick={() => dispatch({ type: 'clearFrameImage', id: frame.id })}
            >
              clear
            </Button>
          ) : null}
        </div>

        <div className="card__row">
          <Checkbox
            label="lock aspect"
            checked={frame.lockAspect}
            disabled={!image}
            onChange={(checked) =>
              dispatch({ type: 'setFrameLockAspect', id: frame.id, lockAspect: checked })
            }
          />
        </div>

        {image?.fileName ? <span className="card__file dim">{image.fileName}</span> : null}
      </div>
    </div>
  );
}
