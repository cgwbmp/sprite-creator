import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { Frame, Settings } from "../types";
import { useDispatch } from "../store/context";
import { groupDigits, type Capacity } from "../lib/capacity";
import { Button } from "./ui/Button";
import { Banner } from "./ui/Banner";
import { FrameCard } from "./FrameCard";
import "../styles/frame-list.css";

interface Props {
  frames: Frame[];
  settings: Settings;
  cap: Capacity;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onInsertFiles: (frameId: string, files: File[]) => void;
  onToggleEnabled: (frame: Frame) => void;
  onAdd: () => void;
}

interface DragState {
  from: number;
  startY: number;
  /** Card top edges + the list bottom, captured at drag start. */
  bounds: { top: number; mid: number }[];
  listTop: number;
  insertAt: number;
}

export function FrameList({
  frames,
  settings,
  cap,
  selectedId,
  onSelect,
  onInsertFiles,
  onToggleEnabled,
  onAdd,
}: Props) {
  const dispatch = useDispatch();
  const listRef = useRef<HTMLUListElement>(null);
  const cardRefs = useRef<(HTMLLIElement | null)[]>([]);
  const markerRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const focusHandleAt = useRef<number | null>(null);

  // Keyboard reorder keeps focus on the handle that moved.
  useEffect(() => {
    const idx = focusHandleAt.current;
    if (idx === null) return;
    focusHandleAt.current = null;
    const card = cardRefs.current[idx];
    card?.querySelector<HTMLButtonElement>(".card__handle")?.focus();
  });

  const clearDragVisuals = useCallback(() => {
    const d = drag.current;
    if (d) {
      const el = cardRefs.current[d.from];
      if (el) el.style.transform = "";
    }
    if (markerRef.current) markerRef.current.style.display = "none";
    drag.current = null;
    setDragIndex(null);
  }, []);

  const onHandlePointerDown = (e: ReactPointerEvent, index: number) => {
    if (frames.length < 2) return;
    e.preventDefault();
    const list = listRef.current;
    if (!list) return;
    const listRect = list.getBoundingClientRect();
    const bounds = cardRefs.current.slice(0, frames.length).map((el) => {
      const r = el!.getBoundingClientRect();
      return { top: r.top, mid: r.top + r.height / 2 };
    });
    drag.current = {
      from: index,
      startY: e.clientY,
      bounds,
      listTop: listRect.top,
      insertAt: index,
    };
    setDragIndex(index);
  };

  const positionMarker = (insertAt: number) => {
    const d = drag.current;
    const marker = markerRef.current;
    if (!d || !marker) return;
    const last = d.bounds[d.bounds.length - 1];
    const lastEl = cardRefs.current[d.bounds.length - 1];
    const bottom = lastEl ? lastEl.getBoundingClientRect().bottom : last.top;
    const y =
      insertAt < d.bounds.length ? d.bounds[insertAt].top - 6 : bottom + 2;
    marker.style.display = "block";
    marker.style.top = `${y - d.listTop}px`;
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const el = cardRefs.current[d.from];
      if (el) el.style.transform = `translateY(${e.clientY - d.startY}px)`;
      let insertAt = d.bounds.findIndex((b) => e.clientY < b.mid);
      if (insertAt === -1) insertAt = d.bounds.length;
      d.insertAt = insertAt;
      positionMarker(insertAt);
    };

    const onUp = () => {
      const d = drag.current;
      if (!d) return;
      const from = d.from;
      const insertAt = d.insertAt;
      const to = insertAt > from ? insertAt - 1 : insertAt;
      clearDragVisuals();
      if (to !== from) {
        dispatch({ type: "moveFrame", from, to });
        setAnnouncement(`frame ${from + 1} moved to position ${to + 1}`);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (drag.current && e.key === "Escape") {
        e.preventDefault();
        clearDragVisuals();
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [clearDragVisuals, dispatch]);

  const onHandleKeyDown = (e: ReactKeyboardEvent, index: number) => {
    const delta = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (delta === 0) return;
    const to = index + delta;
    if (to < 0 || to >= frames.length) return;
    e.preventDefault();
    dispatch({ type: "moveFrame", from: index, to });
    focusHandleAt.current = to;
    setAnnouncement(`frame ${index + 1} moved to position ${to + 1}`);
  };

  const remaining = cap.maxFrames - cap.frames;

  return (
    <section className="flist" aria-label="frames">
      <div className="flist__head">
        <h2>frames ({frames.length})</h2>
        <Button
          onClick={onAdd}
          disabled={!cap.canAdd}
          title={cap.canAdd ? undefined : `sheet limit reached (${cap.max}px)`}
        >
          + add
        </Button>
      </div>

      {cap.full ? (
        <Banner tone="danger">
          sheet full — {cap.frames} / {cap.maxFrames} frames at{" "}
          {settings.frameWidth}px
        </Banner>
      ) : cap.warning ? (
        <Banner tone="warn">
          {groupDigits(cap.used)} / {groupDigits(cap.max)} px — {remaining} more{" "}
          {remaining === 1 ? "frame fits" : "frames fit"} at{" "}
          {settings.frameWidth}px
        </Banner>
      ) : null}

      <div className="flist__wrap">
        <ul className="flist__items" role="list" ref={listRef}>
          {frames.map((frame, i) => (
            <li
              key={frame.id}
              className="flist__slot"
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
            >
              <FrameCard
                frame={frame}
                index={i}
                total={frames.length}
                settings={settings}
                selected={frame.id === selectedId}
                canDuplicate={cap.canAdd}
                isDragging={dragIndex === i}
                onSelect={() => onSelect(frame.id)}
                onInsertFiles={onInsertFiles}
                onToggleEnabled={onToggleEnabled}
                onHandlePointerDown={onHandlePointerDown}
                onHandleKeyDown={onHandleKeyDown}
              />
            </li>
          ))}
        </ul>
        <div className="flist__marker" ref={markerRef} />
      </div>

      {frames.length === 0 ? (
        <p className="flist__empty dim">
          no frames yet — press [+ add], or paste an image
        </p>
      ) : null}

      {frames.length > 0 ? (
        <div className="flist__bottom">
          <div></div>
          <Button
            onClick={onAdd}
            disabled={!cap.canAdd}
            title={
              cap.canAdd ? undefined : `sheet limit reached (${cap.max}px)`
            }
          >
            + add
          </Button>
        </div>
      ) : null}

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
    </section>
  );
}
