# Sprite Creator

A browser app for assembling an animation sprite sheet out of individual images and watching it
loop before you export it. Drop one image per frame, position and scale each one inside its cell,
press **Play**, download a PNG.

**Playback reads from the actual composed sheet, not from the source images.** What animates on
screen is pixel-identical to the PNG you download — there is no second rendering path that can
drift out of sync.

**[Live demo](https://cgwbmp.github.io/sprite-creator/)**

## Quick start

```bash
pnpm install
pnpm dev        # vite dev server
pnpm build      # tsc -b && vite build → static dist/
pnpm preview    # serve the built dist/
pnpm typecheck
```

Requires a modern desktop browser. Not responsive below 900px; mobile is not a target.
`base: './'` is set in [vite.config.ts](vite.config.ts), so the built `dist/` works from a
subdirectory or any plain static serve.

## What it does

**Frames** — add, remove, duplicate, reorder by dragging the `⠿` handle (or focus it and press
`ArrowUp`/`ArrowDown`; `Escape` cancels a drag). Each frame can be disabled: it stays in the list
at 40% opacity with a `SKIPPED` badge and is excluded from the sheet, playback and counts.

**Images** — one image per frame, inserted three ways: paste from the clipboard (goes to the
selected frame, or creates a new one), drag-and-drop onto a frame card, or the `BROWSE` file
picker. PNG/JPEG/WebP/GIF (first frame). Dropping several files onto one frame uses the first and
says so in a toast.

**Per-frame transform** — drag the image to move it, drag a corner handle to resize. Aspect lock
is per frame and on by default; holding `Shift` inverts it mid-drag. Plus `FLIP H` / `FLIP V` and
three one-click framings: `FIT` (scale to fill the cell, centred), `CEN` (centre at current size),
`RST` (100% scale, centred, flips cleared). Every transform value is an integer pixel — no
subpixel positions. Content outside the cell is clipped, and an image dragged fully outside is
allowed; that cell just composes empty.

**Global settings** — frame width and height (1–512), gap between cells (0–64), speed (1–60 fps),
and a background colour with a transparent option. One size applies to every frame.

**Export** — `↓ PNG` writes the composed sheet as
`sprite_{frames}f_{w}x{h}_gap{gap}.png`, e.g. `sprite_4f_32x32_gap0.png`. The background is baked
in only when it isn't transparent.

**Autosave** — `sessionStorage`, debounced 600ms, skipped while a transform drag is in progress.
