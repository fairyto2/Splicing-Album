# Splicing Album · 拼图相册

Import photos from a camera or phone, arrange them freely on a **masked multi-layer canvas**, design and apply **layout templates**, and export **high-resolution CMYK print-ready** images. One React core, packaged for **desktop (Electron)** and **mobile (Capacitor)**.

> 导入相机或手机拍摄的图片，在画布中自由排版（每张照片按遮罩裁切），可编辑/导入/导出布局模板，并导出可供 **CMYK 打印**的高分辨率图片。桌面端基于 Electron，移动端基于 Capacitor，共用一套 React 核心。界面支持**中英文切换**。

---

## Features

- **Multi-page albums** — use the page strip to add, duplicate, remove and reorder single pages or facing spreads. A panoramic photo can occupy one frame across the fold. Switch between either side and the full spread as you edit.
- **Photo and text layers** — crop photos inside their frames, rotate and reorder layers, and add editable titles and captions. Page and layer edits support undo and redo.
- **Layout templates**
  - Built-in grids (1/2/3/4/6-up).
  - Add photo slots and text frames, adjust their sizes and positions, then select **Save**.
  - Saved templates persist across restarts and appear under **My templates**.
  - Import / export template JSON.
  - Applying a template locks those frame positions. Fill the photo slots and edit the text in place.
- **Image library (待选图库)** — search by filename, filter used and unused photos, and open the page and frame from a photo's usage list. Drag from the library on desktop or tap a frame and choose a photo on mobile. Pan or zoom the photo inside the locked frame with a mouse or touch gestures.
- **Automatic layout** — select photos in the library, set their order and the maximum photos per page, then preview the chosen templates and crops before adding the pages.
- **Project files** — save a `.splicing-album` file to carry the editable layout and original photos, including the working library. The editor restores the last saved local draft on startup. Open a legacy `album.json`, select a layer with a missing original, and use **Relink original photo** to recover it with its crop intact.
- **Export**
  - Set bleed and safe margins in **Print settings**. Use **Fill to bleed edge** on an unlocked photo and toggle the print guides while you edit.
  - Review missing originals, empty frames and effective photo resolution before saving a print file.
  - **CMYK** → uncompressed CMYK **TIFF** (print-ready), or **RGB PNG**.
  - Select a print shop's `.icc` or `.icm` CMYK output profile in the export dialog. LittleCMS converts sRGB to the selected profile offline and embeds the profile in the TIFF.
  - Matrix CMYK separation is available for workflows without a specified ICC profile.
  - Export all album pages as a single RGB or CMYK PDF with trim and bleed boxes. CMYK PDF requires the print shop's output ICC profile.
  - Cross-platform save: Electron IPC dialogs (desktop) / Capacitor Filesystem (mobile) / browser download.
- **Multi-language UI** — English and 简体中文, switchable from the toolbar.

## Tech stack

| Area | Choice |
| --- | --- |
| Core UI | React 19 + TypeScript |
| Canvas / scene graph | react-konva + Konva |
| State / history | Zustand + Zundo |
| Desktop | Electron + electron-vite + electron-builder |
| Mobile | Capacitor 8 |
| Build | Vite 7 (pinned — electron-vite v5 supports Vite ≤ 7) |
| Tests | Vitest + Testing Library |

## Getting started

```bash
npm install
npm run dev          # desktop app (Electron) with HMR
npm run dev:web      # the same editor in a browser
```

> **Restricted networks (e.g. mainland China):** GitHub-hosted binaries (Electron) may time out. Set a mirror before installing/running the first time:
> ```bash
> export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
> ```

Generate demo photos to try the editor immediately:

```bash
node samples/gen.js     # writes samples/*.png
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Electron desktop app with HMR |
| `npm run dev:web` | Editor in a browser (also used for mobile dev) |
| `npm run build` | Web build → `dist/` (Capacitor + static host) |
| `npm run build:desktop` | Electron build → `out/{main,preload,renderer}` |
| `npm run package:mac` | Build + package a macOS `.app` |
| `npm run cap:sync` | `build` then `cap sync` (after adding a native platform) |
| `npm run test` / `test:run` | Vitest (watch / single run) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

Run a single test file: `npx vitest run src/data/geometry.test.ts`.

## Architecture

**One React core, two build targets.** `src/` is a normal React + Vite + react-konva app consumed twice:
- `vite build` → `dist/` (Capacitor `webDir`, `base: './'` for relative asset URLs).
- `electron-vite build` → `out/`, reusing the same root `index.html` + `src/`.

**Album data** lives in `src/data/album.ts`. Each ordered spread wraps one `Document` and represents one or two physical pages. The editor derives its Konva nodes from the model at render time. The project archive and local draft store capture the album, library and original photo bytes.

**Photo and text rendering.** The photo layer clips the image to its frame. The text layer shares layout and drawing with the print renderer through `src/lib/drawText.ts`. Frame transforms and crop gestures commit to the history when they finish.

**Export pipeline** (`src/export/`). Print checks validate originals and effective PPI. The canvas renderer composites each spread with bleed at the chosen DPI. PDF export places the same spread raster on both facing pages and crops it to each page's trim and bleed bounds.

**i18n** (`src/i18n/`): a lightweight Zustand-backed dictionary with `{placeholder}` interpolation; language persists in `localStorage`. Add a language by adding a key set to `translations`.

```
src/
  data/        # plain serializable model + geometry (tested)
  state/       # Zustand album, library and template state plus Zundo history
  editor/      # react-konva canvas editor + panels/dialogs
  export/      # print checks, raster rendering, color conversion and PDF export
  lib/         # image cache
  i18n/        # dictionaries + useT() hook
  platform.ts  # cross-platform file save/open
electron/      # main / preload / ipc
```

## Status & limitations

- Very large print sizes are subject to the platform's single-canvas limits.
- Native Capacitor builds require a local Android SDK or Xcode. The Android project is in `android/`.
- Desktop packaging is unsigned. On macOS use **Open** from the app's context menu if prompted.

## License

See [LICENSE](./LICENSE).
