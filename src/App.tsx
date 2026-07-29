import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Frame, ProjectState } from './types';
import { useDispatch, useProject } from './store/context';
import { isPristine } from './store/defaults';
import { capacity, MAX_SHEET_WIDTH } from './lib/capacity';
import { composeSheet, sheetFrames } from './lib/composeSheet';
import { downloadSheetPng } from './lib/download';
import { loadImage } from './lib/imageCache';
import { fileToFrameImage, imageFromClipboard, ImageInputError } from './lib/imageInput';
import {
  clearProject,
  isStorageAvailable,
  loadProject as readProject,
  useAutosave,
} from './lib/storage';
import { fitTransform } from './lib/transform';
import { useAnimation } from './lib/useAnimation';
import { Header } from './components/Header';
import { Preview } from './components/Preview';
import { SettingsPanel } from './components/SettingsPanel';
import { FrameList } from './components/FrameList';
import { Banner } from './components/ui/Banner';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { useToast } from './components/ui/Toast';
import './styles/app.css';

const LIMIT_MESSAGE = `sheet limit reached — ${MAX_SHEET_WIDTH}px max`;

export function App() {
  const state = useProject();
  const dispatch = useDispatch();
  const toast = useToast();

  const [hydrated, setHydrated] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [storageUnavailable] = useState(() => !isStorageAvailable());

  const previewRef = useRef<HTMLCanvasElement>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  /** Outgoing project kept alive for the 10s undo window (§6.6). */
  const undoSnapshot = useRef<ProjectState | null>(null);

  const { settings, frames } = state;
  const cap = useMemo(() => capacity(frames, settings), [frames, settings]);
  const sheet = useMemo(() => composeSheet(frames, settings), [frames, settings]);
  const sheetFrameCount = useMemo(() => sheetFrames(frames).length, [frames]);

  const animation = useAnimation(sheet, settings.fps, previewRef);
  const autosave = useAutosave(state, hydrated);

  /* ---------------------------------------------------------------- *
   * Rehydrate (§10): decode every image before the first paint.
   * ---------------------------------------------------------------- */
  useEffect(() => {
    let alive = true;
    const stored = readProject();
    if (!stored) {
      setHydrated(true);
      return;
    }
    const decodes = stored.frames.map((frame) =>
      frame.image
        ? loadImage(frame.image.dataUrl).then(
            () => frame,
            () => ({ ...frame, image: null }) as Frame, // failed decode → empty frame
          )
        : Promise.resolve(frame),
    );
    Promise.all(decodes).then((decoded) => {
      if (!alive) return;
      dispatch({ type: 'loadProject', project: { ...stored, frames: decoded } });
      setHydrated(true);
    });
    return () => {
      alive = false;
    };
  }, [dispatch]);

  /* ---------------------------------------------------------------- *
   * Image insertion — one pipeline for paste, drop and browse (§6.2).
   * ---------------------------------------------------------------- */
  const insertIntoFrame = useCallback(
    async (frameId: string, files: File[] | (File | Blob)[]) => {
      if (files.length === 0) {
        toast.push('not an image');
        return;
      }
      if (files.length > 1) {
        toast.push(`only 1 image per frame — ${files.length - 1} ignored`);
      }
      try {
        const image = await fileToFrameImage(files[0]);
        dispatch({
          type: 'setFrameImage',
          id: frameId,
          image,
          transform: fitTransform(
            image.naturalWidth,
            image.naturalHeight,
            settings.frameWidth,
            settings.frameHeight,
          ),
        });
      } catch (err) {
        toast.push(err instanceof ImageInputError ? err.message : 'could not read image');
      }
    },
    [dispatch, settings.frameWidth, settings.frameHeight, toast],
  );

  const onInsertFiles = useCallback(
    (frameId: string, files: File[]) => {
      void insertIntoFrame(frameId, files);
    },
    [insertIntoFrame],
  );

  /* Paste anywhere: into the selected frame, else into a brand new one. */
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      const blob = imageFromClipboard(e);
      if (!blob) return;
      e.preventDefault();

      const selected = frames.find((f) => f.id === selectedId);
      if (selected) {
        void insertIntoFrame(selected.id, [blob]);
        return;
      }
      if (!cap.canAdd) {
        toast.push(LIMIT_MESSAGE);
        return;
      }
      // No selection: create the frame, then fill the one we just appended.
      dispatch({ type: 'addFrame' });
      pendingPaste.current = blob;
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [frames, selectedId, cap.canAdd, dispatch, insertIntoFrame, toast]);

  const pendingPaste = useRef<File | Blob | null>(null);
  useEffect(() => {
    const blob = pendingPaste.current;
    if (!blob || frames.length === 0) return;
    pendingPaste.current = null;
    const last = frames[frames.length - 1];
    setSelectedId(last.id);
    void insertIntoFrame(last.id, [blob]);
  }, [frames, insertIntoFrame]);

  /* The browser must never navigate to a dropped file. */
  useEffect(() => {
    const prevent = (e: DragEvent) => e.preventDefault();
    document.addEventListener('dragover', prevent);
    document.addEventListener('drop', prevent);
    return () => {
      document.removeEventListener('dragover', prevent);
      document.removeEventListener('drop', prevent);
    };
  }, []);

  /* Tab-close warning while there is work to lose (§10). */
  useEffect(() => {
    const hasWork = frames.some((f) => f.image !== null);
    if (!hasWork) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [frames]);

  /* ---------------------------------------------------------------- *
   * Capacity-guarded actions (§7.1)
   * ---------------------------------------------------------------- */
  const onAdd = useCallback(() => {
    if (!cap.canAdd) {
      toast.push(LIMIT_MESSAGE);
      return;
    }
    dispatch({ type: 'addFrame' });
  }, [cap.canAdd, dispatch, toast]);

  const onToggleEnabled = useCallback(
    (frame: Frame) => {
      if (!frame.enabled && !cap.canAdd) {
        toast.push(LIMIT_MESSAGE);
        return;
      }
      dispatch({ type: 'setFrameEnabled', id: frame.id, enabled: !frame.enabled });
    },
    [cap.canAdd, dispatch, toast],
  );

  /* ---------------------------------------------------------------- *
   * Export (§9)
   * ---------------------------------------------------------------- */
  const onExport = useCallback(() => {
    if (!sheet) return;
    downloadSheetPng(sheet, settings).catch(() => toast.push('export failed'));
  }, [sheet, settings, toast]);

  /* ---------------------------------------------------------------- *
   * Reset (§6.6)
   * ---------------------------------------------------------------- */
  const openReset = useCallback(() => {
    animation.stop(); // playback pauses while the modal is open, and stays paused
    setConfirmOpen(true);
  }, [animation]);

  const doReset = useCallback(() => {
    setConfirmOpen(false);
    undoSnapshot.current = state;
    dispatch({ type: 'resetProject' });
    setSelectedId(null);
    toast.dismissAll();
    autosave.clearQuotaWarning();
    autosave.cancelPending(); // an in-flight write must not resurrect the project
    clearProject();
    toast.push('project reset', {
      action: {
        label: 'undo',
        onAction: () => {
          const snapshot = undoSnapshot.current;
          undoSnapshot.current = null;
          if (snapshot) dispatch({ type: 'loadProject', project: snapshot });
        },
      },
      onExpire: () => {
        undoSnapshot.current = null;
      },
    });
  }, [state, dispatch, toast, autosave]);

  if (!hydrated) {
    return (
      <div className="loading">
        <span>loading…</span>
      </div>
    );
  }

  return (
    <div className="app">
      <Header
        ref={resetButtonRef}
        canExport={sheetFrameCount > 0}
        canReset={!isPristine(state)}
        onExport={onExport}
        onReset={openReset}
      />

      <main className="app__main">
        <div className="app__left">
          <Preview
            sheet={sheet}
            settings={settings}
            animation={animation}
            canvasRef={previewRef}
          />
          <SettingsPanel
            settings={settings}
            cap={cap}
            sheetFrameCount={sheetFrameCount}
            autosaveSize={autosave.size}
          />
          {storageUnavailable ? <Banner tone="info">autosave unavailable</Banner> : null}
          {autosave.quotaExceeded ? (
            <Banner tone="warn">project too large to autosave — use ↓ png to keep your work</Banner>
          ) : null}
        </div>

        <div className="app__right">
          <FrameList
            frames={frames}
            settings={settings}
            cap={cap}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onInsertFiles={onInsertFiles}
            onToggleEnabled={onToggleEnabled}
            onAdd={onAdd}
          />
        </div>
      </main>

      {confirmOpen ? (
        <ConfirmDialog
          title="reset project?"
          body={`${frames.length} ${frames.length === 1 ? 'frame' : 'frames'} and all settings will be discarded. this cannot be undone after the undo toast expires.`}
          confirmLabel="reset"
          onConfirm={doReset}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
    </div>
  );
}
