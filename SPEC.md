# Sprite Creator — Specification

A standalone web app for assembling an animation sprite sheet from individual images and
previewing it as a looping animation. Pixel-game visual style.

Status: spec v1, ready to implement.

---

## 1. Goal

The user drops one image per frame into a list of fixed-size canvases, positions/scales each
image inside its frame, then presses **Play**. The app composes all frames into a single
horizontal sprite sheet (with a configurable gap between cells) and plays that sheet as a
looped animation at a configurable frame rate. The composed sheet can be downloaded as a PNG.

**Design rule that drives the whole architecture:** playback reads from the *actual composed
sheet*, not from the source images. What you see animating is pixel-identical to what you
download. There is no second rendering path to drift out of sync.

---

## 2. Scope

### In scope
- Frame list: add, remove, duplicate, reorder (drag), enable/disable.
- One image per frame, inserted by paste from clipboard, file picker, or drag-and-drop.
- Per-image transform: move, resize (corner handles, optional aspect lock), flip H/V,
  fit/center/reset.
- Global settings: frame width, frame height, gap, frames-per-second, background color.
- Animation preview with play/pause, integer-scaled, nearest-neighbour.
- Sprite sheet composition + PNG download.
- Autosave to `sessionStorage` (per-tab, so several sprites can be built side by side in
  separate tabs) with quota handling.

### Out of scope (v1)
- Pixel drawing/painting tools — this app *arranges* images, it does not author them.
- Multi-row / grid sheet layouts, power-of-two padding, trimming.
- Rotation, per-frame duration overrides, onion skinning, undo/redo.
- Per-canvas frame sizes (global size only — see §6.1).
- GIF/APNG/spritesheet-JSON export.
- Any backend, account, or network call. The app is fully client-side.

---

## 3. Stack and build

| Concern | Choice |
| --- | --- |
| Framework | React 18 + TypeScript |
| Build | Vite (`npm create vite@latest -- --template react-ts`) |
| Styling | Plain CSS, one stylesheet per component + `styles/tokens.css`. No CSS framework. |
| State | React state in a single `useReducer` store at `App` level, passed via context. No Redux/Zustand. |
| Deps beyond React | **None.** Drag-to-reorder, drag-to-transform, and download are hand-rolled (~150 lines total). No `dnd-kit`, no `file-saver`. |
| Output | `npm run build` → static `dist/` openable from any static host or `file://`-adjacent serve. |
| Target | Modern evergreen desktop browsers. Not responsive below 900px; mobile is not a target. |

Set `base: './'` in `vite.config.ts` so `dist/` works from a subdirectory or local static serve.

---

## 4. Screen layout

Single screen, two columns. Left = preview + global controls (sticky). Right = frame list.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  SPRITE CREATOR  this tab only        [ ↓ PNG ]  [ ↺ RESET ]                │
├──────────────────────────────┬──────────────────────────────────────────────┤
│  ┌────────────────────────┐  │  FRAMES (4)                    [ + ADD ]     │
│  │                        │  │  ⚠ 14 208 / 16 384 — 3 MORE FIT              │
│  │                        │  │  ┌────────────────────────────────────────┐  │
│  │      ▓▒░ PREVIEW ░▒▓   │  │  │ ⠿ 01  ┌──────────┐  [x1 FIT CEN RST]   │  │
│  │       (canvas)         │  │  │       │▚▚▚▚▚▚▚▚▚▚│  [FLIP H] [FLIP V]  │  │
│  │                        │  │  │  [👁] │▚  image ▚│  [🗑] [ ⧉ DUP ]     │  │
│  └────────────────────────┘  │  │       └──────────┘  ☑ lock aspect      │  │
│   [ ▶ PLAY ]  frame 3/4      │  │                     32×32 @ 100%       │  │
│   zoom [ 1x 2x 4x AUTO ]     │  ├────────────────────────────────────────┤  │
│                              │  │ ⠿ 02  ┌──────────┐   … same controls   │  │
│  ── SETTINGS ─────────────   │  │       │  EMPTY   │                     │  │
│  WIDTH   [  32 ] px          │  │       │ paste /  │                     │  │
│  HEIGHT  [  32 ] px          │  │       │ drop /   │                     │  │
│  GAP     [   0 ] px          │  │       │ [BROWSE] │                     │  │
│  SPEED   [   8 ] fps         │  │       └──────────┘                     │  │
│  BG      [ ] ☐ transparent   │  └────────────────────────────────────────┘  │
│                              │                                              │
│  SHEET: 128 × 32 px          │                                              │
│  FRAMES: 4 / 512             │                                              │
└──────────────────────────────┴──────────────────────────────────────────────┘
```

Notes:
- `⠿` is the drag handle. `👁` toggles frame enabled/disabled.
- "SHEET: 128 × 32 px" is a live readout of the composed sheet dimensions (§7).
- The `↓ PNG` button is disabled when there are zero enabled frames.

---

## 5. Data model

```ts
// src/types.ts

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
```

Decoded `HTMLImageElement` objects are **not** part of state. They live in a module-level
`Map<string /*dataUrl*/, HTMLImageElement>` image cache (`src/lib/imageCache.ts`) so that
rendering is synchronous and re-renders don't re-decode. Cache entries are created on insert
and on rehydration from storage; eviction is unnecessary at this scale.

### Reducer actions

```
addFrame | removeFrame(id) | duplicateFrame(id) | moveFrame(fromIndex, toIndex)
setFrameEnabled(id, bool) | setFrameLockAspect(id, bool)
setFrameImage(id, FrameImage)   // also sets transform = fitTransform(...)
clearFrameImage(id)
setTransform(id, Transform)     // used live during drag, coalesced
setSetting(key, value)
loadProject(ProjectState) | resetProject          // §6.6
```

---

## 6. Behaviour

### 6.1 Global frame size

One `frameWidth` × `frameHeight` applies to **every** frame. Changing it:
- resizes all frame canvases immediately;
- leaves each image's `transform` untouched (so a shrunken frame simply clips more);
- does **not** rescale images automatically — the user has `FIT` per frame for that.

Rationale: uniform cell size is what every consumer of a sprite sheet expects, and it keeps
composition math trivial.

### 6.2 Adding and inserting images

`+ ADD` appends a frame with `image: null`. An empty frame shows a dashed drop zone with the
text `paste / drop / [BROWSE]`.

Three insertion paths, all landing in the same `setFrameImage` flow:

1. **Paste** — the app listens for `paste` on `document`. The target frame is the
   *selected* frame (clicking a frame card selects it; selection is UI-only state, not
   persisted). If no frame is selected and a paste arrives with an image, create a new frame
   and use it — unless the sheet is at capacity ([§7.1](#71-sheet-width-limit)), in which case
   the paste is refused with a toast. Read `ClipboardEvent.clipboardData.items`, take the first
   `type.startsWith('image/')`.
2. **Drag-and-drop** — `dragover`/`drop` on the frame card. `dataTransfer.files[0]`.
   Prevent the browser's default navigate-to-file behaviour on the whole document.
3. **File picker** — hidden `<input type="file" accept="image/*">` triggered by `BROWSE`.

Insertion pipeline: `File | Blob` → `FileReader.readAsDataURL` → `new Image()` → on load,
cache the element, then dispatch `setFrameImage` with `naturalWidth/Height` and an initial
transform from `fitTransform()`.

**One image per frame.** Inserting into a frame that already has an image replaces it
(with a confirm-free overwrite — the image is one paste away from being restored, and undo is
out of scope). Dropping *multiple* files on a frame uses the first and ignores the rest,
with a toast: `only 1 image per frame — 3 ignored`.

Rejections (non-image MIME type, decode failure) surface as a toast on the frame card and
leave the frame unchanged.

### 6.3 Per-frame transform

Rendered on the frame's own `<canvas width={frameWidth} height={frameHeight}>` scaled up in
CSS by an editor zoom factor `editorScale = clamp(round(160 / max(fw, fh)), 1, 8)` so small
frames are actually manipulable. All pointer coordinates are divided by `editorScale` and
rounded to integers before entering the transform — **every transform value is an integer
pixel**, no subpixel positions.

- **Move** — pointerdown inside the image rect, pointermove translates `x`/`y`.
- **Resize** — 4 corner handles (8×8 CSS px squares, hit area 14px). Dragging a corner moves
  that corner; the opposite corner is the anchor. Minimum size 1×1.
- **Aspect lock** — per-frame `lockAspect` checkbox (default **on**), plus holding `Shift`
  during a resize inverts the current lock state. When locked, the drag axis with the larger
  delta wins and the other is derived from the image's natural ratio.
- **Flip H / Flip V** — toggles booleans; purely a render-time transform, geometry unchanged.
- **FIT** — `fitTransform`: scale to `min(fw/nw, fh/nh)`, rounded, then centre.
- **CEN** — centre current `w`/`h` in the frame, size unchanged.
- **RST** — 100% scale (`w = nw`, `h = nh`), centred, flips cleared.
- Readout under the canvas: `48×48 @ 150%` (current dest size, and `w/naturalWidth` as %).

Interaction implementation: `pointerdown` → `setPointerCapture` → `pointermove` updates a
`useRef` draft transform and paints the canvas directly (no React re-render per move) →
`pointerup` dispatches the final `setTransform`. This keeps dragging at 60fps and keeps
`sessionStorage` writes off the drag path.

Frame content is clipped to the frame rect (`ctx.rect(); ctx.clip()` — or simply the canvas
bounds, which clip natively).

### 6.4 Frame list operations

- **Reorder** — drag the `⠿` handle. Hand-rolled: on `pointerdown` capture the card's index
  and height, track `pointermove`, compute the target index from cursor Y against the list's
  card boundaries, show a 2px insertion marker between cards, dispatch `moveFrame` on drop.
  `Escape` cancels. Keyboard equivalent required: with the handle focused, `ArrowUp` /
  `ArrowDown` move the frame one position (`aria-label="reorder frame 3, use arrow keys"`).
- **Duplicate** — deep-copies image reference + transform + flags, inserts directly after the
  source. New `id`. The `dataUrl` string is shared, so the image cache entry is reused —
  duplicating costs no extra memory.
- **Remove** — no confirm dialog. Removing the last frame returns the list to its empty state.
- **Enable/disable** — disabled frames render at 40% opacity with a `SKIPPED` badge, are
  excluded from the sheet, playback, frame count, and the sheet-size readout. Frame numbering
  in the list shows position in the list; the preview counter shows position among *enabled*
  frames.

`+ ADD` and `⧉ DUP` are disabled, and re-enabling a disabled frame is refused, once the sheet
is at its width ceiling — see [§7.1](#71-sheet-width-limit).

### 6.5 Global settings inputs

All are `<input type="number">` with `min`/`max`/`step=1`, each clamped on blur and on change.

| Field | Range | Default | Behaviour on change |
| --- | --- | --- | --- |
| WIDTH | 1–512, further capped by §7.1 | 32 | resize all frame canvases, repaint |
| HEIGHT | 1–512 | 32 | resize all frame canvases, repaint |
| GAP | 0–64, further capped by §7.1 | 0 | recompose sheet, update readout |
| SPEED | 1–60 | 8 | takes effect on the next frame tick, no restart |
| BG | color + "transparent" checkbox | transparent | repaint editor + preview; baked into export only when not transparent |

Empty / `NaN` input reverts to the last valid value on blur. Out-of-range values clamp with a
brief red flash on the field rather than a modal.

### 6.6 Reset project

`↺ RESET` in the header, styled with `--danger`. It is the only destructive action in the app
that isn't scoped to a single frame, so it gets a confirmation step and an undo window.

**Disabled state** — the button is disabled when there is nothing to reset: zero frames *and*
settings equal to `defaults`. No point offering to clear an already-clean project.

**Confirmation** — a custom modal, not `window.confirm`. The native dialog can't be styled and
would break the pixel-art rules in §11 with a system-chrome box in the middle of the screen.
(The `beforeunload` prompt in §10 stays native only because the browser mandates it.)

```
        ┌────────────────────────────────────────┐
        │  RESET PROJECT?                        │
        │                                        │
        │  4 FRAMES AND ALL SETTINGS WILL BE     │
        │  DISCARDED. THIS CANNOT BE UNDONE      │
        │  AFTER THE UNDO TOAST EXPIRES.         │
        │                                        │
        │            [ CANCEL ]  [ RESET ]       │
        └────────────────────────────────────────┘
```

- The message states the live frame count so the weight of the action is concrete.
- `[ CANCEL ]` receives focus on open and is the safe default; `[ RESET ]` uses `--danger`.
- `Escape` cancels. `Enter` activates the focused button — so a reflexive Enter cancels rather
  than destroys. Focus is trapped in the modal (`Tab` cycles the two buttons) and returns to
  the `↺ RESET` button on close.
- Overlay is `--bg-void` at 80% alpha, click-outside cancels. The modal is `role="alertdialog"`
  with `aria-labelledby` / `aria-describedby`.
- Playback pauses while the modal is open.

**What reset does**, in order:

1. Stop playback and cancel the rAF handle.
2. Snapshot the outgoing `ProjectState` into a module-level ref (for undo).
3. `dispatch(resetProject)` → `frames: []`, `settings: {...defaults}`.
4. Clear the selected-frame id, dismiss all toasts, clear the quota banner (§10) and the
   capacity banner (§7.1).
5. `sessionStorage.removeItem(KEY)`.
6. Leave the decoded-image cache alone — it's keyed by data URL and bounded by what was
   inserted this session; clearing it would break the undo path, and it is garbage-collected
   with the tab.

Everything resets, settings included — "whole project" means the frame size and speed too, not
just the images.

**Undo window** — after resetting, a toast with an action button:

```
PROJECT RESET                    [ UNDO ]   (10s)
```

`UNDO` dispatches `loadProject(snapshot)`, which restores frames, transforms, and settings
exactly; the image cache still holds every decoded image, so restoration is instant and
needs no re-decoding. After 10s the toast dismisses and the snapshot ref is nulled. This is
the one place the app has an undo affordance — cheap here because the whole project state is a
single serialisable object, and worth it because the alternative is a silent unrecoverable
wipe. It does **not** generalise into a full undo stack (out of scope, §2).

---

## 7. Sprite sheet composition

`src/lib/composeSheet.ts`

```ts
export interface Sheet {
  canvas: HTMLCanvasElement;
  frameCount: number;   // enabled frames only
  cellWidth: number;
  cellHeight: number;
  gap: number;
}

export function composeSheet(frames: Frame[], settings: Settings): Sheet | null;
```

Layout — single horizontal row, gap **between** cells only, no outer margin:

```
sheetWidth  = n * frameWidth + (n - 1) * gap      // n = enabled frames with an image
sheetHeight = frameHeight
cell i origin x = i * (frameWidth + gap)
```

Returns `null` when `n === 0`.

Algorithm:
1. Create an offscreen canvas at `sheetWidth × sheetHeight`.
2. `ctx.imageSmoothingEnabled = false` (nearest-neighbour is mandatory for pixel art).
3. If `settings.background !== null`, `fillRect` the whole sheet. Gap regions therefore take
   the background colour when set, and stay transparent otherwise.
4. For each enabled frame with an image, in list order:
   - `ctx.save()`, translate to the cell origin, `ctx.beginPath(); ctx.rect(0,0,fw,fh); ctx.clip()`,
   - apply flips (`translate` + `scale(-1,1)` / `scale(1,-1)` around the dest rect),
   - `ctx.drawImage(img, t.x, t.y, t.w, t.h)`, `ctx.restore()`.
5. Return the canvas.

Frames whose `image === null` are skipped entirely — they do **not** produce an empty cell,
and they do not count toward `n`. (An intentional blank frame is achieved with a fully
transparent image; a frame the user simply hasn't filled shouldn't silently inject a hole
into the animation.)

Composition is memoised on `[frames, settings]` identity via `useMemo`, so it re-runs on edit
but not on every animation tick.

### 7.1 Sheet width limit

```ts
// src/lib/capacity.ts
export const MAX_SHEET_WIDTH = 16384;   // hard ceiling
export const WARN_RATIO = 0.85;         // amber zone starts here (13 927px)
```

`16384` is the smallest maximum canvas dimension among current desktop browsers (Safari;
Chrome and Firefox allow 32767). Exceeding it doesn't throw — the canvas silently becomes
`0×0` and `toBlob` yields a blank or null result. That failure mode is invisible until the
user opens the exported PNG, so the limit is enforced **before** it can be reached rather than
warned about after.

**Prospective vs actual count.** Composition counts enabled frames *with an image* (`n`).
Capacity is instead measured against `nProspective` = **all enabled frames, including empty
ones**. An empty canvas is a promise of a cell; blocking only once images are attached would
let the user add 60 canvases, fill them one by one, and hit the wall mid-workflow. The guard
uses the pessimistic count.

```ts
export interface Capacity {
  used: number;        // width of nProspective cells
  max: number;         // MAX_SHEET_WIDTH
  frames: number;      // nProspective
  maxFrames: number;   // floor((MAX_SHEET_WIDTH + gap) / (frameWidth + gap))
  canAdd: boolean;     // frames < maxFrames
  warning: boolean;    // used >= max * WARN_RATIO  (and not full)
  full: boolean;       // frames >= maxFrames
}

export function capacity(frames: Frame[], settings: Settings): Capacity;
```

Width of `k` cells: `k * frameWidth + (k - 1) * gap` (zero for `k === 0`).

**Blocked at capacity** — every action that would add a cell is disabled when `full`:

| Action | Behaviour when `full` |
| --- | --- |
| `+ ADD` | Disabled, `title`/`aria-describedby` → `sheet limit reached (16384px)` |
| `⧉ DUP` on any frame | Disabled, same message |
| Paste with no frame selected (which would create a frame) | Blocked, toast `sheet limit reached — 16384px max` |
| Enabling a disabled frame | Blocked, toast with the same message; the toggle stays off |

Removing, disabling, or shrinking WIDTH/GAP lifts the block immediately — the guard is derived
state, never a latched flag.

**Approaching the limit** — while `warning` is true, a persistent amber banner sits above the
frame list:

```
⚠ 14 208 / 16 384 px — 3 MORE FRAMES FIT AT 512px
```

The remaining-frame count is `maxFrames - frames`. At `full` the same banner turns
`--danger` and reads `SHEET FULL — 32 / 32 FRAMES AT 512px`. The banner explains *which*
lever to pull; it always names the current frame width, because reducing WIDTH or GAP is the
usual fix.

**Settings clamp dynamically.** WIDTH and GAP cannot be raised to a value that would push
existing frames past the ceiling, so their effective maxima are derived from the current
prospective count (`k = nProspective`, `k >= 1`):

```
maxWidth = clamp(floor((MAX_SHEET_WIDTH - (k - 1) * gap) / k), 1, 512)
maxGap   = clamp(floor((MAX_SHEET_WIDTH - k * frameWidth) / (k - 1)), 0, 64)   // k >= 2
```

These feed the inputs' `max` attribute, so the steppers stop at the real ceiling and typing a
larger number clamps to it. When a clamp is active the field shows a dim suffix —
`WIDTH [ 409 ] px  MAX 409` — so the reduced ceiling is explained rather than mysterious.
With the default 32px frames the ceiling is 512 frames, far past any practical animation, so
the clamp is invisible in normal use and only appears at genuine extremes.

**Height** is never involved: `sheetHeight === frameHeight ≤ 512`, always legal. The canvas
*area* limit (~268M px² desktop) is unreachable at `16384 × 512 = 8.4M px²`.

**Sheet readout** in the settings panel gains the capacity fraction:

```
SHEET: 4 224 × 32 px      FRAMES 4 / 512
```

---

## 8. Playback

`src/lib/useAnimation.ts` — a hook owning a `requestAnimationFrame` loop.

- State: `playing: boolean`, `currentIndex: number`.
- The loop uses a time accumulator, not `setInterval`:
  ```
  const dt = now - last; last = now; acc += dt;
  const interval = 1000 / settings.fps;
  while (acc >= interval) { acc -= interval; index = (index + 1) % n; }
  if (indexChanged) blit(index);
  ```
  This keeps timing correct when the browser throttles rAF and when `fps` changes mid-play.
  Clamp `acc` to `5 * interval` so a backgrounded tab doesn't burn a catch-up spin on return.
- **Blit** — one `drawImage` from the composed sheet into the preview canvas:
  ```
  drawImage(sheet.canvas, index * (fw + gap), 0, fw, fh,  0, 0, fw, fh)
  ```
  The preview canvas backing store is exactly `fw × fh`; magnification is CSS
  (`width: fw * zoom px; image-rendering: pixelated`). Never scale by enlarging the backing
  store — that would blur and would decouple preview from export.
- **Play/Pause** — one toggle button whose glyph is `▶` / `❙❙`. Pausing holds the current
  frame. Playing again continues from it (no restart-from-zero).
- Preview shows `frame 3/4` (1-based, among enabled frames).
- **Zoom** — `1x / 2x / 4x / AUTO`. `AUTO` picks the largest integer scale fitting the
  preview box (min 1).
- Background: when `settings.background === null`, the preview element sits on the CSS
  checkerboard; otherwise on that solid colour. The preview canvas itself is never filled —
  the sheet already carries the background when one is set, so preview and export agree.
- Edge cases: `n === 0` → preview shows `NO FRAMES`, play button disabled.
  `n === 1` → play is allowed; it holds a single frame (still ticks, visually static).
- On unmount and on `playing → false`, cancel the rAF handle.

---

## 9. Export

`↓ PNG` button in the header:

1. `composeSheet(...)` (the memoised result — same object playback uses).
2. `canvas.toBlob(blob => ..., 'image/png')`.
3. `URL.createObjectURL` → hidden `<a download>` → click → `revokeObjectURL`.
4. Filename: `sprite_{n}f_{fw}x{fh}_gap{gap}.png`, e.g. `sprite_4f_32x32_gap0.png`.

Disabled when `n === 0`. No metadata JSON, no clipboard copy in v1.

---

## 10. Persistence

`src/lib/storage.ts`, **`sessionStorage`**, key `spriteCreator.project.v1`.

**Why session, not local:** `sessionStorage` is scoped to the browsing context, so each tab is
an independent project. Open three tabs, build three different sprites, none overwrites
another. The tradeoff is deliberate and must be surfaced in the UI (see the header note
below): closing the tab discards the project.

- Serialise the whole `ProjectState` (images as data URLs) with `JSON.stringify`.
- Each tab gets its own store automatically — no session id, no tab coordination, no
  `storage` event listener. A duplicated tab (Cmd-D / "Duplicate Tab") inherits a *copy* of
  the session store and then diverges, which is the desired behaviour.
- **Debounced 600ms**, and skipped entirely while a transform drag is in progress.
- On load: parse, validate `version === 1`, clamp all settings into range, drop malformed
  frames, then decode every `dataUrl` into the image cache before first paint (show a
  `LOADING…` state until all decodes settle; failed decodes become empty frames).
- **Quota guard** — `sessionStorage` is ~5MB per origin per tab, and data URLs are ~33% larger
  than the binary. Wrap `setItem` in try/catch. On `QuotaExceededError`:
  - do not clear existing storage (the last good save stays as a fallback);
  - set a persistent warning banner: `⚠ project too large to autosave — use ↓ PNG to keep your work`;
  - stop retrying until the payload shrinks below the last-known-good size.
- Show total payload size in the settings panel footer when above 2MB: `autosave 2.4MB / ~5MB`.
- `↺ RESET` removes the storage key as part of its sequence — see [§6.6](#66-reset-project).
  The debounced writer must not resurrect the cleared project: cancel any pending flush before
  `removeItem`, or the in-flight timer will re-save the pre-reset state a few hundred ms later.
- **Tab-close warning** — because the project dies with the tab, register a
  `beforeunload` handler that calls `preventDefault()` whenever there is at least one frame
  with an image, producing the browser's native "leave site?" prompt. Skip it when the project
  is empty so a stray reload of a blank app isn't nagged.
- **Header note** — a persistent `--text-dim` line next to the title:
  `THIS TAB ONLY — ↓ PNG TO KEEP`. This is the honest disclosure of the session-scoped model;
  without it, a closed tab reads as data loss.

---

## 11. Visual design — pixel game style

`src/styles/tokens.css` defines the whole vocabulary; components consume variables only.

**Rules (non-negotiable, these are what make it read as pixel-art):**
- `border-radius: 0` everywhere. No exceptions.
- No blurred shadows. Depth is hard offset blocks only: `box-shadow: 4px 4px 0 var(--shadow)`.
- Borders are 2px solid, single colour. Bevels are drawn as an inset highlight/lowlight pair:
  `box-shadow: inset 2px 2px 0 var(--bevel-light), inset -2px -2px 0 var(--bevel-dark)`.
- No CSS transitions or easing on interactive states — state changes are instant, or stepped
  via `animation-timing-function: steps(n)`.
- All spacing on a 4px grid. All borders/handles at even pixel sizes.
- `image-rendering: pixelated` on every canvas and every raster image.

**Type** — a bundled pixel font, self-hosted (no CDN, keeps the build standalone):
`public/fonts/PressStart2P.woff2` (SIL OFL 1.1), declared via `@font-face`, fallback
`"Courier New", monospace`. Body text 10px, headings 12–16px, `letter-spacing: 0.5px`,
`line-height: 1.6` (pixel fonts need the air). All UI labels UPPERCASE.

**Palette** — dark, limited, 8 values:

```css
--bg-void:    #14121c;  /* page */
--bg-panel:   #24202f;  /* cards, panels */
--bg-sunken:  #100e16;  /* inputs, preview well */
--border:     #4a4260;
--shadow:     #0b0910;
--text:       #e8e4f0;
--text-dim:   #8a819f;
--accent:     #5ce65c;  /* primary action, play, focus ring */
--accent-2:   #e6c65c;  /* selected frame, warnings */
--danger:     #e6595c;  /* delete */
```

**Components**
- Buttons: 2px border, bevel inset, `4px 4px 0` shadow; `:active` removes the shadow and
  shifts `translate(4px, 4px)` — the classic press. `:disabled` → `--text-dim`, no shadow.
- Number inputs: `--bg-sunken`, 2px border, inset bevel reversed (dark top-left), pixel font,
  `text-align: right`. Hide the native spinners; supply `▲`/`▼` 12px stepper buttons.
- Checkbox: custom 16px box, checked state is a 8px `--accent` square inset, no SVG tick.
- Focus: `outline: 2px solid var(--accent); outline-offset: 2px`. Never removed.
- Checkerboard (transparency): `repeating-conic-gradient` at 8px, `#2a2635`/`#211e2b`.
- Toasts: a bottom-left stack of bordered panels, 3s auto-dismiss, `steps(4)` slide-in. A toast
  may carry one action button (`[ UNDO ]`, §6.6), which extends its life to 10s and shows a
  stepped countdown bar drawn as 10 discrete 4px blocks — never a smooth progress bar.
- Modal (§6.6): overlay `--bg-void` at 80%, panel `--bg-panel` with a 2px `--border` and an
  `8px 8px 0 var(--shadow)` block shadow, no fade — it appears in one frame. Max-width 400px,
  centred. Buttons right-aligned in a 4px-grid row, `[ CANCEL ]` first.
- Frame card: `--bg-panel`, selected card gets a 2px `--accent-2` border. Dragging card gets
  `opacity: .5` and follows the cursor; the insertion marker is a 2px `--accent` bar.

**Accessibility despite the styling** — every icon button has an `aria-label`; the frame list
is a `<ul role="list">` with reorder announced via a polite live region; contrast of `--text`
on `--bg-panel` and `--accent` on `--bg-void` meets 4.5:1. Colour is never the only signal
(disabled frames also carry the `SKIPPED` text badge).

---

## 12. File structure

```
sprite-creator/
├─ index.html
├─ vite.config.ts            base: './'
├─ package.json
├─ tsconfig.json
├─ SPEC.md
├─ public/
│  └─ fonts/PressStart2P.woff2
└─ src/
   ├─ main.tsx
   ├─ App.tsx                 store provider + layout
   ├─ types.ts
   ├─ store/
   │  ├─ reducer.ts            ProjectState reducer + actions
   │  ├─ context.tsx           provider, useProject(), useDispatch()
   │  └─ defaults.ts           default settings, newFrame()
   ├─ lib/
   │  ├─ composeSheet.ts       §7
   │  ├─ capacity.ts           §7.1 sheet width limit + derived input maxima
   │  ├─ useAnimation.ts       §8
   │  ├─ transform.ts          fitTransform, centre, reset, resizeCorner, clampTransform
   │  ├─ imageCache.ts         dataUrl → HTMLImageElement map + loadImage()
   │  ├─ imageInput.ts         paste / drop / file → FrameImage
   │  ├─ storage.ts            §10 load/save/quota
   │  └─ download.ts           §9
   ├─ components/
   │  ├─ Header.tsx            title, session note, export, reset (§6.6)
   │  ├─ Preview.tsx           preview canvas, play/pause, counter, zoom
   │  ├─ SettingsPanel.tsx     size/gap/fps/bg inputs, sheet readout
   │  ├─ FrameList.tsx         list + reorder logic
   │  ├─ FrameCard.tsx         one frame: canvas + controls
   │  ├─ FrameCanvas.tsx       transform interaction + painting
   │  ├─ DropZone.tsx          empty-frame state
   │  └─ ui/                   Button, NumberInput, Checkbox, Toast, Banner,
   │                           ConfirmDialog (focus trap, Escape, click-outside)
   └─ styles/
      ├─ tokens.css
      └─ *.css                 one per component
```

---

## 13. Edge cases

| Case | Behaviour |
| --- | --- |
| 0 frames | Preview `NO FRAMES`, play + export disabled, sheet readout `—` |
| All frames disabled | Same as 0 frames |
| Frames present but all empty | Same as 0 frames (empty frames never enter the sheet) |
| 1 enabled frame | Play allowed, static image, counter `1/1` |
| Image much larger than frame | Clipped by the frame; `FIT` is the escape hatch |
| Image dragged fully outside frame | Allowed; cell composes empty. No auto-clamp (it would fight legitimate off-centre framing) |
| Sheet approaching 16384px wide | Amber banner with remaining frame count (§7.1) from 85% |
| Sheet at 16384px | ADD / DUP disabled, enable-toggle and new-frame paste refused (§7.1). The limit can never be exceeded, so export cannot silently produce a blank PNG |
| WIDTH or GAP raised with many frames present | Input `max` clamps to the derived ceiling, shown as `MAX 409` beside the field (§7.1) |
| Animated GIF inserted | First frame only, silently — documented in the drop-zone hint |
| SVG inserted | Rasterised at its intrinsic size by the browser; accepted |
| Corrupt / non-image file | Toast `not an image`, frame unchanged |
| `fps` changed while playing | Applies from the next tick, no restart |
| Frame size changed while playing | Sheet recomposes; playback continues at the same index (clamped) |
| Tab backgrounded | rAF pauses; accumulator clamp prevents a burst of catch-up frames on return |
| sessionStorage full | §10 quota guard: banner, keep last good save, no data loss in memory |
| sessionStorage unavailable (hardened privacy settings) | App works fully, one-time banner `autosave unavailable` |
| Second tab opened | Independent empty project; the first tab is untouched |
| Tab closed with unsaved frames | Native `beforeunload` prompt (§10) |
| RESET on an empty default project | Button disabled — nothing to clear (§6.6) |
| RESET while playing | Playback stops before the modal opens; it does not resume on cancel |
| UNDO after reset, then reload | The restored project was re-saved by the debounced writer, so the reload brings it back |
| Reload during the 10s undo window | Storage key is already gone → empty project; the undo snapshot is in memory only and dies with the reload |

---

## 14. Acceptance criteria

1. `npm install && npm run build` produces a `dist/` that runs with no network requests.
2. `+ ADD` four times, paste an image into each → four frame cards each showing its image.
3. Setting WIDTH/HEIGHT to `48/48` resizes all four canvases; images keep their positions.
4. Dragging an image inside a frame moves it in whole pixels and stays inside the frame
   bounds visually (clipped, not overflowing the card).
5. Corner-resize with `lock aspect` on preserves the image's natural ratio; with it off,
   stretches freely; `Shift` inverts the behaviour mid-drag.
6. `FLIP H` mirrors the frame content and the mirrored result appears in both preview and
   exported PNG.
7. Reordering frames by drag changes the animation order and the sheet's cell order.
8. Disabling frame 2 makes the animation cycle 3 frames and the sheet 3 cells wide.
9. `▶ PLAY` loops the animation; `SPEED 2` visibly runs at ~2 frames/second; `❙❙` holds the
   current frame and resuming continues from it.
10. With WIDTH `512` and GAP `0`, adding frames shows the amber banner from frame 28 onward,
    and at frame 32 (`16384px`) `+ ADD` and every `⧉ DUP` become disabled, the enable-toggle
    on a disabled frame refuses with a toast, and WIDTH's `max` reads `512` while GAP's reads
    `0`. Removing one frame re-enables all of it immediately.
11. `GAP 4` with four 32px frames yields a sheet readout of `140 × 32` and an exported PNG of
    exactly 140×32 with 4px of transparent (or background-coloured) space between cells.
12. The exported PNG, cut into cells, is pixel-identical to the frames shown in the preview.
13. Nearest-neighbour everywhere: a 4x-zoomed 16px sprite shows hard square pixels, no blur.
14. Reloading the tab (F5) restores frames, images, transforms, and all settings.
    Opening a **second tab** gives an empty project, and edits in either tab never affect the
    other. Closing a tab with frames raises the native leave-site prompt.
15. `↺ RESET` opens a styled confirm naming the frame count; `Escape`, click-outside, and
    `[ CANCEL ]` all leave the project untouched; `[ RESET ]` empties the frame list, returns
    every setting to its default, and clears the session store. The follow-up toast's
    `[ UNDO ]` restores frames, transforms, and settings exactly, with no image re-decoding.
    On a fresh empty project the button is disabled.
16. Nothing in the UI has rounded corners, blurred shadows, or an animated easing transition.
17. Every interactive control is reachable and operable by keyboard, including reorder and the
    reset confirmation.

---

## 15. Build order

1. Vite scaffold, tokens.css, font, `ui/` primitives (Button, NumberInput, Checkbox).
2. `types.ts`, reducer, context, defaults. Frame list with add/remove only, no images.
3. `imageCache` + `imageInput`: paste/drop/browse into a frame, painted untransformed.
4. `transform.ts` + `FrameCanvas` interaction: move, resize, aspect lock, flips, fit/cen/rst.
5. `composeSheet` + `capacity` + sheet/frames readout. Verify by dumping the sheet into the
   DOM temporarily. Wire the capacity banner and the ADD/DUP/enable guards here, while the
   composition math is fresh — not as a late polish item.
6. `useAnimation` + `Preview`: play/pause, counter, zoom.
7. Export PNG.
8. Reorder / duplicate / enable-toggle.
9. `storage.ts` sessionStorage autosave + rehydrate + quota banner + beforeunload guard.
10. `ConfirmDialog` + reset flow with undo toast (§6.6).
11. Toasts, edge-case warnings, accessibility pass, final visual polish.
