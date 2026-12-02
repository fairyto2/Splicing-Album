import { create, useStore } from 'zustand';
import { temporal } from 'zundo';
import { v4 as uuid } from 'uuid';
import type { CanvasSpec, Document, Fit, ImagePlacement, Layer, LibraryImage, Rect, Template, TextContent, TextRole } from '@/data/types';
import type { ProjectContents } from '@/data/project';
import { createDocument, maxZIndex } from '@/data/document';
import { defaultTextContent, initialTextFrame, isTextContent } from '@/data/text';
import { clampPlacement, defaultFrameForAspect, fitPlacement, normalizeAngle, type Point } from '@/data/geometry';
import {
  createAlbum, createSpread, layersOutsideView, layoutFromTemplate, spreadViewBounds,
  type Album, type AlbumSpread, type PageCount, type SpreadView,
} from '@/data/album';
import { fullBleedPhoto } from '@/data/printGeometry';

export interface EditorState {
  album: Album;
  activeSpreadId: string;
  spreadView: SpreadView;
  selectedLayerId: string | null;
  zoom: number;
  /** Working image library, saved with the project. */
  library: LibraryImage[];

  // --- document mutators (each creates one undo entry) ---
  addPhoto(src: string, naturalW: number, naturalH: number, position?: Point): void;
  addText(role: TextRole): void;
  setLayerText(id: string, patch: Partial<Omit<TextContent, 'role'>>): void;
  /** Fill an empty template-slot layer with an image, cover-fit. */
  fillSlot(id: string, src: string, naturalW: number, naturalH: number): void;
  updateLayer(id: string, patch: Partial<Layer>): void;
  relinkPhoto(id: string, expectedSrc: string, photo: { src: string; w: number; h: number }): void;
  updateLayerFrame(id: string, frame: Rect): void;
  setLayerPlacement(id: string, placement: ImagePlacement): void;
  removeLayer(id: string): void;
  moveLayerZ(id: string, dir: 'up' | 'down'): void;
  setLayerOpacity(id: string, opacity: number): void;
  setLayerFit(id: string, fit: Fit): void;
  fillBleed(id: string): void;
  /** Rotate a layer around its frame centre. Degrees, normalized to (-180, 180]. */
  setLayerRotation(id: string, degrees: number): void;
  setCanvas(patch: Partial<CanvasSpec>): void;
  setFrameLocked(locked: boolean): void;
  applyTemplate(template: Template): void;
  loadDocument(doc: Document): void;
  loadAlbum(album: Album): void;
  selectSpread(id: string, layerId?: string): void;
  setSpreadView(view: SpreadView): void;
  addSpread(pageCount: PageCount): void;
  appendSpreads(spreads: AlbumSpread[], replaceBlankPage?: boolean): void;
  duplicateSpread(id: string): void;
  removeSpread(id: string): void;
  moveSpread(id: string, targetIndex: number): void;

  // --- template authoring ---
  /** Start a blank, unlocked layout for designing a new template. */
  newTemplate(): void;
  /** Add an empty, resizable frame (a slot) in the centre of the canvas. */
  addSlot(): void;

  // --- library (non-history) ---
  addToLibrary(items: LibraryImage[]): void;
  removeFromLibrary(id: string): void;
  clearLibrary(): void;

  // --- user templates (persisted to localStorage, non-history) ---
  userTemplates: Template[];
  addUserTemplate(template: Template): void;
  deleteUserTemplate(name: string): void;

  // --- non-history UI state ---
  selectLayer(id: string | null): void;
  setZoom(zoom: number): void;
}

const mutateLayer = (layers: Layer[], id: string, fn: (layer: Layer) => Layer): Layer[] =>
  layers.map((layer) => (layer.id === id ? fn(layer) : layer));

export function selectActiveSpread(state: Pick<EditorState, 'album' | 'activeSpreadId'>): AlbumSpread {
  return state.album.spreads.find(({ id }) => id === state.activeSpreadId) ?? state.album.spreads[0];
}

export function selectDocument(state: Pick<EditorState, 'album' | 'activeSpreadId'>): Document {
  return selectActiveSpread(state).document;
}

function updateDocument(state: EditorState, update: (doc: Document) => Document): Pick<EditorState, 'album'> {
  const active = selectActiveSpread(state);
  const document = update(active.document);
  return {
    album: {
      ...state.album,
      spreads: state.album.spreads.map((spread) => spread.id === active.id ? { ...spread, document } : spread),
    },
  };
}

function insertSpreads(state: EditorState, index: number, additions: AlbumSpread[]): Partial<EditorState> {
  if (additions.length === 0) return state;
  const spreads = [...state.album.spreads];
  spreads.splice(index, 0, ...additions);
  return {
    album: { ...state.album, spreads },
    activeSpreadId: additions[0].id,
    spreadView: 'spread',
    selectedLayerId: null,
  };
}

// --- user-template persistence (localStorage) ---
const USER_TEMPLATES_KEY = 'splicing-album:user-templates';

function readUserTemplates(): Template[] {
  try {
    const raw = localStorage.getItem(USER_TEMPLATES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as Template[]) : [];
  } catch {
    return [];
  }
}

function writeUserTemplates(list: Template[]): void {
  try {
    localStorage.setItem(USER_TEMPLATES_KEY, JSON.stringify(list));
  } catch {
    /* ignore quota / private-mode errors */
  }
}

const initialAlbum = createAlbum();

export const useEditorStore = create<EditorState>()(
  temporal(
    (set, get) => ({
      album: initialAlbum,
      activeSpreadId: initialAlbum.spreads[0].id,
      spreadView: 'spread',
      selectedLayerId: null,
      zoom: 1,
      library: [],
      userTemplates: readUserTemplates(),

      addPhoto: (src, naturalW, naturalH, position) => {
        const state = get();
        const active = selectActiveSpread(state);
        const { document } = active;
        const { selectedLayerId, spreadView } = state;
        const outsideView = new Set(layersOutsideView(active, spreadView));
        const slotsInView = document.layers.filter((layer) => !layer.text && !layer.imageSrc && !outsideView.has(layer));

        // Template mode: only fill existing empty slots.
        if (document.frameLocked) {
          const target = slotsInView.find((l) => l.id === selectedLayerId) ?? slotsInView[0];
          if (target) {
            get().fillSlot(target.id, src, naturalW, naturalH);
            get().selectLayer(target.id);
          }
          return;
        }

        // Free mode: add a new movable, resizable layer.
        const selected = position ? undefined : slotsInView.find((l) => l.id === selectedLayerId);
        if (selected) {
          get().fillSlot(selected.id, src, naturalW, naturalH);
          return;
        }
        const bounds = spreadViewBounds(active, spreadView);
        const pageCanvas = { ...document.canvas, widthMM: spreadView === 'spread' || active.pageCount === 1
          ? document.canvas.widthMM
          : document.canvas.widthMM / 2 };
        const frame = defaultFrameForAspect(pageCanvas, naturalW / naturalH);
        if (position) {
          frame.x = Math.max(bounds.x, Math.min(position.x - frame.w / 2, bounds.x + bounds.w - frame.w));
          frame.y = Math.max(bounds.y, Math.min(position.y - frame.h / 2, bounds.y + bounds.h - frame.h));
        } else {
          frame.x += bounds.x;
        }
        const layer: Layer = {
          id: uuid(),
          name: `Photo ${document.layers.length + 1}`,
          imageSrc: src,
          imageW: naturalW,
          imageH: naturalH,
          frame,
          rotation: 0,
          placement: fitPlacement(naturalW, naturalH, frame.w, frame.h, 'cover'),
          opacity: 1,
          zIndex: maxZIndex(document.layers) + 1,
          fit: 'cover',
        };
        set((s) => ({
          ...updateDocument(s, (doc) => ({ ...doc, layers: [...doc.layers, layer] })),
          selectedLayerId: layer.id,
        }));
      },

      addText: (role) => set((s) => {
        const spread = selectActiveSpread(s);
        const bounds = spreadViewBounds(spread, s.spreadView);
        const outside = new Set(layersOutsideView(spread, s.spreadView));
        const { document } = spread;
        const count = document.layers.filter((layer) => layer.text?.role === role && !outside.has(layer)).length;
        const layer: Layer = {
          id: uuid(), name: role === 'title' ? 'Title' : 'Caption',
          text: defaultTextContent(role),
          imageSrc: '', imageW: 0, imageH: 0, fit: 'cover',
          frame: initialTextFrame(bounds, role, count, document.canvas.dpi),
          placement: { x: 0, y: 0, scale: 1 },
          rotation: 0, opacity: 1, zIndex: maxZIndex(document.layers) + 1,
        };
        return {
          ...updateDocument(s, (doc) => ({ ...doc, layers: [...doc.layers, layer] })),
          selectedLayerId: layer.id,
        };
      }),

      setLayerText: (id, patch) => {
        const layer = selectDocument(get()).layers.find((item) => item.id === id);
        if (!layer?.text) return;
        const text = { ...layer.text, ...patch };
        if (isTextContent(text)) get().updateLayer(id, { text });
      },

      fillSlot: (id, src, naturalW, naturalH) => {
        const layer = selectDocument(get()).layers.find((item) => item.id === id);
        if (!layer || layer.text) return;
        const { w, h } = layer.frame;
        get().updateLayer(id, {
          imageSrc: src, imageW: naturalW, imageH: naturalH,
          placement: clampPlacement(fitPlacement(naturalW, naturalH, w, h, 'cover'), naturalW, naturalH, w, h),
        });
      },

      updateLayer: (id, patch) =>
        set((s) => updateDocument(s, (doc) => ({
          ...doc,
          layers: mutateLayer(doc.layers, id, (layer) => ({ ...layer, ...patch })),
        }))),

      relinkPhoto: (id, expectedSrc, photo) => {
        const layer = selectDocument(get()).layers.find((item) => item.id === id && item.imageSrc === expectedSrc);
        if (!layer) throw new Error('The original photo layer is no longer active');
        if (layer.imageW <= 0 || layer.imageH <= 0 || layer.imageW * photo.h !== layer.imageH * photo.w) {
          throw new Error('Choose a photo with the same proportions as the original');
        }
        get().updateLayer(id, {
          imageSrc: photo.src,
          imageW: photo.w,
          imageH: photo.h,
          placement: { ...layer.placement, scale: layer.placement.scale * layer.imageW / photo.w },
        });
      },

      updateLayerFrame: (id, frame) => get().updateLayer(id, { frame }),

      fillBleed: (id) => {
        const state = get();
        const document = selectDocument(state);
        if (document.frameLocked) return;
        const layer = document.layers.find((item) => item.id === id);
        if (layer?.imageSrc && layer.imageW > 0 && layer.imageH > 0) {
          state.updateLayer(id, fullBleedPhoto(document.canvas, layer));
        }
      },

      setLayerPlacement: (id, placement) =>
        set((s) => updateDocument(s, (doc) => ({
          ...doc,
          layers: mutateLayer(doc.layers, id, (l) => ({
            ...l,
            placement: clampPlacement(placement, l.imageW, l.imageH, l.frame.w, l.frame.h),
          })),
        }))),

      removeLayer: (id) =>
        set((s) => ({
          ...updateDocument(s, (doc) => ({ ...doc, layers: doc.layers.filter((l) => l.id !== id) })),
          selectedLayerId: s.selectedLayerId === id ? null : s.selectedLayerId,
        })),

      moveLayerZ: (id, dir) =>
        set((s) => {
          const byZ = [...selectDocument(s).layers].sort((a, b) => a.zIndex - b.zIndex);
          const i = byZ.findIndex((l) => l.id === id);
          const j = dir === 'up' ? i + 1 : i - 1;
          if (i < 0 || j < 0 || j >= byZ.length) return {};
          const idA = byZ[i].id;
          const idB = byZ[j].id;
          const zA = byZ[i].zIndex;
          const zB = byZ[j].zIndex;
          return updateDocument(s, (doc) => ({
            ...doc,
            layers: doc.layers.map((l) => {
              if (l.id === idA) return { ...l, zIndex: zB };
              if (l.id === idB) return { ...l, zIndex: zA };
              return l;
            }),
          }));
        }),

      setLayerOpacity: (id, opacity) => get().updateLayer(id, { opacity }),

      setLayerRotation: (id, degrees) => get().updateLayer(id, { rotation: normalizeAngle(degrees) }),

      setLayerFit: (id, fit) =>
        set((s) => updateDocument(s, (doc) => ({
          ...doc,
          layers: mutateLayer(doc.layers, id, (l) => ({
            ...l,
            fit,
            placement: clampPlacement(
              fitPlacement(l.imageW, l.imageH, l.frame.w, l.frame.h, fit), l.imageW, l.imageH, l.frame.w, l.frame.h,
            ),
          })),
        }))),

      setCanvas: (patch) =>
        set((s) => updateDocument(s, (doc) => ({ ...doc, canvas: { ...doc.canvas, ...patch } }))),

      setFrameLocked: (locked) => set((s) => updateDocument(s, (doc) => ({ ...doc, frameLocked: locked }))),

      applyTemplate: (template) =>
        set((s) => ({
          ...updateDocument(s, () => layoutFromTemplate(selectActiveSpread(s), s.spreadView, template)),
          selectedLayerId: null,
        })),

      loadDocument: (doc) => get().loadAlbum(createAlbum(doc)),

      loadAlbum: (album) => set({
        album, activeSpreadId: album.spreads[0].id, spreadView: 'spread', selectedLayerId: null,
      }),

      selectSpread: (id, layerId) => set((s) => {
        const spread = s.album.spreads.find((item) => item.id === id);
        if (!spread) return s;
        return {
          activeSpreadId: id,
          spreadView: 'spread',
          selectedLayerId: layerId && spread.document.layers.some((layer) => layer.id === layerId) ? layerId : null,
        };
      }),

      setSpreadView: (view) => set((s) => {
        if (selectActiveSpread(s).pageCount === 1 || s.spreadView === view) return s;
        return { spreadView: view, selectedLayerId: null };
      }),

      addSpread: (pageCount) => set((s) => {
        const active = selectActiveSpread(s);
        const canvas = { ...active.document.canvas, widthMM: active.document.canvas.widthMM / active.pageCount * pageCount };
        const index = s.album.spreads.indexOf(active) + 1;
        return insertSpreads(s, index, [createSpread(createDocument(canvas), pageCount)]);
      }),

      appendSpreads: (spreads, replaceBlankPage = false) => set((s) => {
        if (spreads.length === 0) return s;
        const [first] = s.album.spreads;
        if (replaceBlankPage && s.album.spreads.length === 1 && first.pageCount === 1 &&
            first.document.layers.length === 0 && !first.document.background) {
          return insertSpreads({ ...s, album: { ...s.album, spreads: [] } }, 0, spreads);
        }
        return insertSpreads(s, s.album.spreads.length, spreads);
      }),

      duplicateSpread: (id) => set((s) => {
        const index = s.album.spreads.findIndex((spread) => spread.id === id);
        if (index < 0) return s;
        const spread = s.album.spreads[index];
        const document = {
          ...spread.document,
          layers: spread.document.layers.map((layer) => ({ ...layer, id: uuid() })),
        };
        return insertSpreads(s, index + 1, [createSpread(document, spread.pageCount)]);
      }),

      removeSpread: (id) => set((s) => {
        const { album } = s;
        const index = album.spreads.findIndex((item) => item.id === id);
        if (index < 0 || album.spreads.length === 1) return s;
        const spreads = album.spreads.filter((item) => item.id !== id);
        const updatedAlbum = { ...album, spreads };
        if (selectActiveSpread(s).id !== id) return { album: updatedAlbum };
        return {
          album: updatedAlbum,
          activeSpreadId: spreads[Math.min(index, spreads.length - 1)].id,
          spreadView: 'spread',
          selectedLayerId: null,
        };
      }),

      moveSpread: (id, targetIndex) => set((s) => {
        const index = s.album.spreads.findIndex((item) => item.id === id);
        if (index < 0 || !Number.isInteger(targetIndex) || targetIndex < 0 ||
            targetIndex >= s.album.spreads.length || index === targetIndex) return s;
        const spreads = [...s.album.spreads];
        const [spread] = spreads.splice(index, 1);
        spreads.splice(targetIndex, 0, spread);
        return { album: { ...s.album, spreads } };
      }),

      newTemplate: () =>
        set((s) => ({
          ...updateDocument(s, (doc) => ({
            ...doc,
            layers: layersOutsideView(selectActiveSpread(s), s.spreadView),
            frameLocked: false,
          })),
          selectedLayerId: null,
        })),

      addSlot: () =>
        set((s) => {
          const document = selectDocument(s);
          const { x, y, w, h } = spreadViewBounds(selectActiveSpread(s), s.spreadView);
          const sw = Math.round(w * 0.4);
          const sh = Math.round(h * 0.4);
          const layer: Layer = {
            id: uuid(),
            name: `Slot ${document.layers.length + 1}`,
            imageSrc: '',
            imageW: 0,
            imageH: 0,
            frame: { x: x + (w - sw) / 2, y: y + (h - sh) / 2, w: sw, h: sh },
            rotation: 0,
            placement: { x: 0, y: 0, scale: 1 },
            opacity: 1,
            zIndex: maxZIndex(document.layers) + 1,
            fit: 'cover',
          };
          return {
            ...updateDocument(s, (doc) => ({ ...doc, frameLocked: false, layers: [...doc.layers, layer] })),
            selectedLayerId: layer.id,
          };
        }),

      addToLibrary: (items) => set((s) => ({ library: [...s.library, ...items] })),
      removeFromLibrary: (id) => set((s) => ({ library: s.library.filter((i) => i.id !== id) })),
      clearLibrary: () => set(() => ({ library: [] })),

      addUserTemplate: (template) =>
        set((s) => {
          const list = [...s.userTemplates.filter((t) => t.name !== template.name), template];
          writeUserTemplates(list);
          return { userTemplates: list };
        }),
      deleteUserTemplate: (name) =>
        set((s) => {
          const list = s.userTemplates.filter((t) => t.name !== name);
          writeUserTemplates(list);
          return { userTemplates: list };
        }),

      selectLayer: (id) => set(() => ({ selectedLayerId: id })),
      setZoom: (zoom) => set(() => ({ zoom })),
    }),
    {
      partialize: (state) => ({ album: state.album }),
      equality: (previous, current) => previous.album === current.album,
      limit: 100,
    },
  ),
);

// --- history helpers (zundo temporal store) ---
const temporalStore = useEditorStore.temporal;

export function loadEditorProject({ document: album, library }: ProjectContents<Album>): void {
  useEditorStore.setState({
    album,
    library,
    activeSpreadId: album.spreads[0].id,
    spreadView: 'spread',
    selectedLayerId: null,
  });
  temporalStore.getState().clear();
}

function restoreRelevantSelection() {
  const state = useEditorStore.getState();
  const spread = selectActiveSpread(state);
  if (spread.id !== state.activeSpreadId) {
    state.selectSpread(spread.id);
  } else if (state.selectedLayerId && !spread.document.layers.some(({ id }) => id === state.selectedLayerId)) {
    state.selectLayer(null);
  }
}

export function undo(): void {
  temporalStore.getState().undo();
  restoreRelevantSelection();
}

export function redo(): void {
  temporalStore.getState().redo();
  restoreRelevantSelection();
}

/** React hook for reactive undo/redo availability. */
export function useHistory() {
  const past = useStore(temporalStore, (s) => s.pastStates.length);
  const future = useStore(temporalStore, (s) => s.futureStates.length);
  return { canUndo: past > 0, canRedo: future > 0 };
}
