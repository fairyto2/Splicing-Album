# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Splicing Album** — import photos (camera/phone), arrange them freely on a masked multi-layer canvas, edit/import/export layout templates, and export high-resolution **CMYK print-ready** images. One React core, two targets: **desktop (Electron)** and **mobile (Capacitor)**.

The editor supports multi-page albums, editable text and photos, portable projects, and RGB or CMYK print export.

## Hard requirements (shape every decision)

1. **Editable/importable templates** — canvas, photo slots and text styles serialized as JSON.
2. **Multi-layer canvas with correct masking** — each photo's visible pixels are exactly `image ∩ frame`. Mask correctness is verified by unit tests.
3. **Cross-platform packaging** — one React core wrapped for Electron (desktop) and Capacitor (mobile).

## Architecture

**One shared core, two build targets.** `src/` is a normal React + Vite + react-konva app. It is consumed twice:
- `vite build` → `dist/` (used by Capacitor, `webDir: 'dist'`, and any static host). `base: './'` keeps asset URLs relative for `capacitor://localhost`.
- `electron-vite build` → `out/{main,preload,renderer}`, where the renderer reuses the same root `index.html` + `src/`.

Avoid `@capacitor-community/electron` (known Vite breakage) — Electron is driven directly by electron-vite.

**Album model.** `src/data/album.ts` stores ordered single pages and facing spreads. Each spread wraps a `Document`. The editor derives Konva nodes from the document. Geometry is in design pixels at the document's DPI, and physical page dimensions are in millimeters.

**Layer = masked image.** A photo renders as two nodes (`src/editor/PhotoLayer.tsx`): a clipped `Group` (clipFunc = frame rect) holding the image, plus an interactive `Rect` (the frame handle) that is draggable + resizeable via `Transformer`. `clipFunc` is derived from the frame at render — never stored. Interactions commit to the store only on drag/transform END (one undo entry per gesture).

**State.** `src/state/editorStore.ts` tracks the album in Zundo. Page selection and zoom are transient. The project ZIP and IndexedDB draft both preserve the album and library with the original photo bytes.

**Export pipeline.** `src/export/preflight.ts` checks original files, empty frames and effective print resolution. `render.ts` composites visible photo and text layers with bleed at the export DPI. `PrintPdfService.ts` uses shared spread rasters to preserve continuity across the fold and assigns trim and bleed boxes per page.

**Platform file I/O:** `src/platform.ts` — `saveBytes` / `openJsonText` work on desktop (Electron IPC via the `desktop` contextBridge), mobile (Capacitor Filesystem, dynamic-imported so it stays a lazy chunk on web), and plain web (browser download / file input).

### CMYK color conversion

`LcmsWasmConverter` converts sRGB canvas pixels to the chosen CMYK ICC profile using relative colorimetric rendering and black-point compensation. `ExportService` embeds the selected profile in TIFF. `MatrixCmykConverter` provides matrix separation for workflows without a specified print profile. Both converters run offline on desktop and mobile.

## Commands

```
npm run dev          # electron-vite dev — desktop app with HMR (needs the Electron binary)
npm run dev:web      # vite — the same editor in a browser (also used for mobile dev)
npm run build        # vite build → dist/ (Capacitor + web)
npm run build:desktop# electron-vite build → out/{main,preload,renderer}
npm run cap:sync     # build && cap sync (after adding a native platform)
npm run typecheck    # tsc --noEmit
npm run test         # vitest (watch)
npm run test:run     # vitest run (CI)
npm run lint         # eslint .
```
Run a single test file: `npx vitest run src/data/geometry.test.ts` (or `npx vitest run -t "covers the frame"`).

**Electron binary.** `npm install` fetches it via postinstall. If installation is interrupted, run `node node_modules/electron/install.js`. Native Capacitor builds require local Xcode or the Android SDK. The Android project is included.

## Toolchain notes (pinned for peer-compat)
The ecosystem is mid-migration to Vite 8, but **electron-vite v5 only supports Vite ≤ 7**, so this project pins the Vite-7 set: `vite@^7`, `@vitejs/plugin-react@^5`, `vitest@^3`. React 19 + react-konva 19 + konva 10. TypeScript here is new enough that `baseUrl` is removed — `paths` use relative entries (`"@/*": ["./src/*"]`); the `@` alias is also set in all three Vite configs.

## Verification
Run `npm run typecheck`, `npm run test:run`, `npm run build` and `npm run build:desktop`. To exercise the editor, add photos across several pages, apply a template, save and reopen the project, and export a PDF. Use `pdfinfo -box` to inspect page dimensions.
