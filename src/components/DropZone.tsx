import { useRef } from 'react';
import { editorScale } from '../lib/transform';
import '../styles/dropzone.css';

interface Props {
  frameWidth: number;
  frameHeight: number;
  onFiles: (files: File[]) => void;
}

export function DropZone({ frameWidth, frameHeight, onFiles }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const scale = editorScale(frameWidth, frameHeight);

  return (
    <div
      className="dropzone"
      style={{ width: frameWidth * scale, height: frameHeight * scale }}
    >
      <span className="dropzone__hint">
        paste / drop
        <br />
        <span className="dropzone__note">gif → 1st frame</span>
      </span>
      <button type="button" className="dropzone__browse" onClick={() => inputRef.current?.click()}>
        [ browse ]
      </button>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}
