import { useDeferredValue, useMemo, useState } from 'react';
import { planAlbumLayout, type PlannedPage } from '@/data/automaticLayout';
import { photoArrangementArea, planPhotoArrangement, type ArrangementRegion } from '@/data/photoArrangement';
import { builtInTemplates } from '@/data/template';
import type { CanvasSpec, LibraryImage } from '@/data/types';
import { createShapeMask } from '@/lib/photoLayoutMask';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { useAutoLayoutBackground } from './AutoLayoutBackground';
import { defaultArrangementSettings, type ArrangementMode, type ArrangementSettings } from './PhotoArrangementFields';

const builtIn = builtInTemplates();
export const layoutModes = ['template', 'rectangle', 'text', 'polygon'] as const;
type LayoutMode = typeof layoutModes[number];

interface LayoutDraft {
  mode: LayoutMode;
  photoIds: string[];
  templateIndexes: ReadonlySet<number>;
  limits: Record<LayoutMode, number>;
  settings: ArrangementSettings;
  variation: number;
}

export function useAutomaticLayout() {
  const [draft, setDraft] = useState<LayoutDraft | null>(null);
  const deferredDraft = useDeferredValue(draft);
  const previewDraft = draft && deferredDraft;
  const [pageIndex, setPageIndex] = useState(0);
  const library = useEditorStore((s) => s.library);
  const custom = useEditorStore((s) => s.userTemplates);
  const spread = useEditorStore(selectActiveSpread);
  const view = useEditorStore((s) => s.spreadView);
  const appendSpreads = useEditorStore((s) => s.appendSpreads);
  const backdrop = useAutoLayoutBackground();
  const templates = useMemo(() => [...builtIn, ...custom], [custom]);
  const libraryById = useMemo(() => new Map(library.map((photo) => [photo.id, photo])), [library]);

  const sourceCanvas = spread.document.canvas;
  const { pageCount } = spread;
  const canvas = useMemo<CanvasSpec>(() => ({
    ...sourceCanvas,
    widthMM: sourceCanvas.widthMM / pageCount,
    bindingEdge: pageCount === 2 && view !== 'spread'
      ? (view === 'left' ? 'right' : 'left')
      : sourceCanvas.bindingEdge,
  }), [sourceCanvas, pageCount, view]);
  const area = useMemo(() => photoArrangementArea(canvas), [canvas]);

  const { pages, status } = useMemo<{ pages: PlannedPage[]; status?: string }>(() => {
    if (!previewDraft) return { pages: [] };
    const { mode, photoIds, templateIndexes, settings, variation } = previewDraft;
    const selected = photoIds.map((id) => libraryById.get(id)).filter((photo) => photo !== undefined);
    if (!selected.length) return { pages: [], status: 'auto.dropPhotos' };

    const maximumPerPage = previewDraft.limits[mode];
    if (!Number.isSafeInteger(maximumPerPage) || maximumPerPage < 1) {
      return { pages: [], status: 'auto.invalidMaximum' };
    }
    if (mode === 'template') {
      const eligible = templates.filter((_, index) => templateIndexes.has(index));
      const pages = planAlbumLayout(selected, eligible, maximumPerPage);
      return { pages, status: pages.length ? undefined : 'auto.noTemplates' };
    }

    if (!area) return { pages: [], status: 'auto.invalidPage' };
    if (!Number.isFinite(settings.gapMM) || settings.gapMM < 0) return { pages: [], status: 'auto.invalidGap' };
    let region: ArrangementRegion;
    if (mode === 'rectangle') {
      region = { kind: 'rectangle', order: settings.order, uniformity: settings.uniformity / 100 };
    } else {
      if (mode === 'text' && !settings.text.trim()) return { pages: [], status: 'auto.enterText' };
      const mask = createShapeMask(area, mode === 'text'
        ? { kind: 'text', text: settings.text, size: settings.textSize }
        : { kind: 'polygon', points: settings.points });
      if (!mask) return { pages: [], status: mode === 'text' ? 'auto.invalidText' : 'auto.invalidPolygon' };
      region = { kind: 'shape', mask, repeat: settings.repeat };
    }

    const arrange = (variation: number) => planPhotoArrangement(selected, {
      canvas, maximumPerPage, region, gapMM: settings.gapMM, preferredPhoto: settings.preferredPhoto, variation,
    });
    const pages = arrange(variation);
    if (pages?.length) return { pages };
    if (variation) {
      const initial = arrange(0);
      if (initial?.length) return { pages: initial, status: 'auto.noAlternative' };
    }
    return { pages: [], status: 'auto.noSpace' };
  }, [area, canvas, libraryById, previewDraft, templates]);

  const { background } = backdrop;
  const previews = useMemo(() => background ? pages.map((page) => ({
    ...page,
    spread: { ...page.spread, document: { ...page.spread.document, background } },
  })) : pages, [background, pages]);
  const index = Math.max(0, Math.min(pageIndex, previews.length - 1));
  const selected = draft?.photoIds.map((id) => libraryById.get(id)).filter((photo) => photo !== undefined) ?? [];
  const pending = draft !== previewDraft;
  const canApply = !pending && previews.length > 0 && backdrop.ready;
  const canVary = draft && draft.mode !== 'template' && (draft.mode === 'rectangle'
    ? Math.min(draft.limits.rectangle, selected.length) > 1 &&
      (draft.settings.order === 'automatic' || draft.settings.order === 'ordered')
    : selected.length > 1 || draft.settings.repeat);

  const close = () => {
    setDraft(null);
    backdrop.reset();
  };

  return {
    draft, selected, templates, backdrop, previews, index, setPageIndex, canApply, canVary,
    aspect: area ? area.w / area.h : canvas.widthMM / canvas.heightMM,
    status: pending ? 'auto.updating' : status,
    close,
    toggle() {
      if (draft) {
        close();
      } else {
        setDraft({
          mode: 'template', photoIds: [], templateIndexes: new Set(templates.map((_, index) => index)),
          limits: { template: 3, rectangle: 6, text: 36, polygon: 36 },
          settings: defaultArrangementSettings, variation: 0,
        });
        setPageIndex(0);
      }
    },
    change(changes: Partial<LayoutDraft>) {
      setDraft((current) => current && { ...current, variation: 0, ...changes });
    },
    addPhoto({ id }: LibraryImage) {
      setDraft((current) => {
        if (!current || current.photoIds.includes(id)) return current;
        return { ...current, photoIds: [...current.photoIds, id], variation: 0 };
      });
    },
    apply() {
      if (!canApply) return;
      appendSpreads(previews.map(({ spread }) => spread), true);
      backdrop.keepPhoto();
      close();
    },
  };
}
