import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent } from 'react';
import { Group, Image as KImage, Layer as KLayer, Rect, Stage, Transformer } from 'react-konva';
import type Konva from 'konva';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import type { Layer as LayerT, LibraryImage } from '@/data/types';
import { spreadViewBounds, type AlbumSpread } from '@/data/album';
import { toFrameLocal, zoomPlacement, type Point } from '@/data/geometry';
import { printBounds } from '@/data/printGeometry';
import { useImage, useImages } from '@/lib/imageCache';
import { rasterizePageBackground, rasterizePhotoFillBackground } from '@/lib/pageBackground';
import { PhotoLayer } from './PhotoLayer';
import { usePhotoReframe } from './usePhotoReframe';
import { TextLayer } from './TextLayer';
import { PrintGuides } from './PrintGuides';
import { PrintSettingsDialog } from './PrintSettingsDialog';

interface Props {
  onChoosePhoto?(layerId: string): void;
  onDropPhoto?(image: LibraryImage): void;
  layoutPreview?: AlbumSpread | null;
}

/** Hit-test a canvas-space point against a layer's (possibly rotated) frame. */
function pointInLayerFrame(point: Point, layer: LayerT): boolean {
  const { x, y } = toFrameLocal(point, layer);
  return x >= 0 && x <= layer.frame.w && y >= 0 && y <= layer.frame.h;
}

export function CanvasStage({ onChoosePhoto, onDropPhoto, layoutPreview }: Props) {
  const active = useEditorStore(selectActiveSpread);
  const activeView = useEditorStore((s) => s.spreadView);
  const activeLayerId = useEditorStore((s) => s.selectedLayerId);
  const readOnly = layoutPreview !== undefined;
  const spread = layoutPreview ?? active;
  const view = layoutPreview ? 'spread' : activeView;
  const doc = spread.document;
  const { pageCount } = spread;
  const selectedLayerId = readOnly ? null : activeLayerId;
  const library = useEditorStore((s) => s.library);
  const selectLayer = useEditorStore((s) => s.selectLayer);
  const setLayerPlacement = useEditorStore((s) => s.setLayerPlacement);
  const fillSlot = useEditorStore((s) => s.fillSlot);
  const addPhoto = useEditorStore((s) => s.addPhoto);
  const setCanvas = useEditorStore((s) => s.setCanvas);
  const { t } = useT();

  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [guidesVisible, setGuidesVisible] = useState(true);
  const [printSettingsOpen, setPrintSettingsOpen] = useState(false);

  const trRef = useRef<Konva.Transformer>(null);
  const nodesRef = useRef<Map<string, Konva.Rect>>(new Map());
  const registerNode = useCallback((id: string, node: Konva.Rect | null) => {
    if (node) nodesRef.current.set(id, node);
    else nodesRef.current.delete(id);
  }, []);

  const { bleed } = printBounds(doc.canvas);
  const { background } = doc;
  const transparent = background?.kind === 'transparent';
  const backgroundImage = useImage(background?.kind === 'image' ? background.imageSrc : '');
  const photoSources = useMemo(() => background?.kind === 'photo-fill'
    ? Array.from(new Set(doc.layers.filter((layer) => !layer.text && layer.imageSrc).map((layer) => layer.imageSrc)))
    : [], [background?.kind, doc.layers]);
  const photoImages = useImages(photoSources);
  const backgroundBitmap = useMemo(() => {
    if (bleed.w <= 0 || bleed.h <= 0) return undefined;
    if (background?.kind === 'image' && backgroundImage) {
      return rasterizePageBackground(backgroundImage, doc.canvas, background.blurMM,
        Math.min(1, 1600 / Math.max(bleed.w, bleed.h)));
    }
    if (background?.kind === 'photo-fill') {
      const images: Record<string, HTMLImageElement> = {};
      for (const layer of doc.layers) {
        const image = photoImages.get(layer.imageSrc);
        if (image) images[layer.id] = image;
      }
      return rasterizePhotoFillBackground(doc, images);
    }
    return undefined;
  }, [background, backgroundImage, bleed.w, bleed.h, doc, photoImages]);
  useLayoutEffect(() => {
    if (layoutPreview) stageRef.current?.draw();
  }, [layoutPreview, backgroundBitmap]);
  const { x: viewX, w: viewWidth } = spreadViewBounds(spread, view);
  const singleSide = pageCount === 2 && view !== 'spread';
  const clipX = singleSide && view === 'right' ? viewX : bleed.x;
  const clipWidth = singleSide ? viewWidth - bleed.x : bleed.w;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setVp({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (vp.w && vp.h && clipWidth && bleed.h) {
      const fit = Math.min(vp.w / clipWidth, vp.h / bleed.h) * 0.9;
      if (Number.isFinite(fit) && fit > 0) setZoom(fit);
    }
  }, [vp.w, vp.h, clipWidth, bleed.h, view]);

  const offsetX = (vp.w - clipWidth * zoom) / 2 - clipX * zoom;
  const offsetY = (vp.h - bleed.h * zoom) / 2 - bleed.y * zoom;
  const toCanvasPoint = useCallback((clientX: number, clientY: number): Point | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    const rect = stage.content.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) * vp.w / rect.width - offsetX) / zoom,
      y: ((clientY - rect.top) * vp.h / rect.height - offsetY) / zoom,
    };
  }, [offsetX, offsetY, vp.h, vp.w, zoom]);

  const sorted = [...doc.layers].sort((a, b) => a.zIndex - b.zIndex);
  const pointInCanvas = (point: Point) => point.x >= clipX && point.x <= clipX + clipWidth &&
    point.y >= bleed.y && point.y <= bleed.y + bleed.h;
  const layerAt = (point: Point, matches: (layer: LayerT) => boolean = () => true): LayerT | undefined => {
    if (!pointInCanvas(point)) return;
    for (let index = sorted.length - 1; index >= 0; index--) {
      const layer = sorted[index];
      if (matches(layer) && pointInLayerFrame(point, layer)) return layer;
    }
  };
  const { preview, handlers } = usePhotoReframe({
    enabled: !readOnly && doc.frameLocked, spreadId: spread.id, zoom, stageRef, toCanvasPoint, layerAt,
  });
  const selected = doc.frameLocked ? doc.layers.find((layer) => layer.id === selectedLayerId && !layer.text) : undefined;

  // Attach the Transformer only in free mode (frames unlocked).
  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    if (doc.frameLocked || !selectedLayerId) {
      tr.nodes([]);
      return;
    }
    const node = nodesRef.current.get(selectedLayerId);
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedLayerId, doc.layers, doc.frameLocked]);

  // Wheel-zoom the image inside the frame under the cursor (locked mode reframe).
  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    if (!doc.frameLocked) return;
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const point = { x: (pointer.x - offsetX) / zoom, y: (pointer.y - offsetY) / zoom };
    const top = layerAt(point, (layer) => !layer.text && layer.imageW > 0);
    if (!top) return;
    e.evt.preventDefault();
    const factor = e.evt.deltaY < 0 ? 1.1 : 1 / 1.1;
    // Anchor in the layer's unrotated frame-local space so the zoom stays under
    // the cursor even when the layer is rotated.
    const local = toFrameLocal(point, top);
    const np = zoomPlacement(
      top.placement,
      top.imageW,
      top.imageH,
      top.frame,
      factor,
      local.x,
      local.y,
    );
    setLayerPlacement(top.id, np);
  };

  const handleDrop = (e: ReactDragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('application/x-library-id') || e.dataTransfer.getData('text/plain');
    if (!id) return;
    const item = library.find((i) => i.id === id);
    if (!item) return;
    if (onDropPhoto) {
      onDropPhoto(item);
      return;
    }
    const point = toCanvasPoint(e.clientX, e.clientY);
    if (!point || !pointInCanvas(point)) return;
    const slot = layerAt(point, (layer) => !layer.text);
    if (slot) {
      fillSlot(slot.id, item.src, item.w, item.h);
      selectLayer(slot.id);
    } else if (!doc.frameLocked) {
      addPhoto(item.src, item.w, item.h, point);
    }
  };

  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (doc.frameLocked) return;
    const target = e.target;
    const name = target.attrs?.name;
    if (target === target.getStage() || name === 'background' || name === 'guide') {
      selectLayer(null);
    }
  };

  return (
    <div
      className="stage-wrap"
      ref={containerRef}
      data-crop-locked={!readOnly && doc.frameLocked ? '' : undefined}
      data-layout-preview={layoutPreview ? '' : undefined}
      {...handlers}
      onDragOver={readOnly && !onDropPhoto ? undefined : (e) => {
        if (onDropPhoto && !e.dataTransfer.types.includes('application/x-library-id')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={readOnly && !onDropPhoto ? undefined : handleDrop}
    >
      <div className="stage-tools">
        {onChoosePhoto && selected && (
          <button type="button" onClick={() => onChoosePhoto(selected.id)}>
            {t(selected.imageSrc ? 'canvas.replacePhoto' : 'canvas.choosePhoto')}
          </button>
        )}
        <div className="print-controls">
          <button type="button" aria-pressed={guidesVisible} onClick={() => setGuidesVisible(!guidesVisible)}>
            {t('print.guides')}
          </button>
          {!readOnly && <button type="button" onClick={() => setPrintSettingsOpen(true)}>{t('print.settings')}</button>}
        </div>
      </div>
      <div className="zoom-controls">
        <button onClick={() => setZoom((z) => Math.max(0.05, z * 0.8))} aria-label={t('canvas.zoomOut')}>
          −
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(8, z * 1.25))} aria-label={t('canvas.zoomIn')}>
          +
        </button>
        {!readOnly && doc.frameLocked && <span className="badge">{t('canvas.framesLocked')}</span>}
      </div>

      {transparent && vp.w > 0 && vp.h > 0 && (
        <div className="stage-checkerboard" aria-hidden="true" style={{
          left: offsetX + clipX * zoom, top: offsetY + bleed.y * zoom,
          width: clipWidth * zoom, height: bleed.h * zoom,
        }} />
      )}
      {vp.w > 0 && vp.h > 0 && (
        <Stage
          ref={stageRef}
          width={vp.w}
          height={vp.h}
          onMouseDown={readOnly ? undefined : handleStageMouseDown}
          onWheel={readOnly ? undefined : handleWheel}
        >
          <KLayer listening={!readOnly}>
            <Group
              x={offsetX}
              y={offsetY}
              scaleX={zoom}
              scaleY={zoom}
              clip={singleSide ? { x: clipX, y: bleed.y, width: clipWidth, height: bleed.h } : undefined}
            >
              {!transparent && <Rect
                name="background"
                x={bleed.x}
                y={bleed.y}
                width={bleed.w}
                height={bleed.h}
                fill="#ffffff"
                shadowBlur={24 / zoom}
                shadowColor="rgba(0,0,0,0.45)"
                shadowOffsetX={0}
                shadowOffsetY={4 / zoom}
              />}
              {backgroundBitmap && (
                <KImage image={backgroundBitmap} x={bleed.x} y={bleed.y} width={bleed.w} height={bleed.h}
                  listening={false} />
              )}
              <Group clipX={bleed.x} clipY={bleed.y} clipWidth={bleed.w} clipHeight={bleed.h}>
                {sorted.map((layer) => {
                  const props = {
                    layer, selected: layer.id === selectedLayerId, zoom, frameLocked: readOnly || doc.frameLocked, registerNode,
                  };
                  if (layer.text) return <TextLayer key={layer.id} {...props} text={layer.text} dpi={doc.canvas.dpi} />;
                  return (
                    <PhotoLayer key={layer.id} {...props}
                      previewPlacement={doc.frameLocked && preview?.layerId === layer.id ? preview.placement : undefined} />
                  );
                })}
              </Group>
              {guidesVisible && <PrintGuides canvas={doc.canvas} pageCount={pageCount} zoom={zoom} />}

              <Transformer
                ref={trRef}
                rotateEnabled={false}
                keepRatio={false}
                flipEnabled={false}
                borderStroke="#2d7ff9"
                anchorStroke="#2d7ff9"
                anchorFill="#ffffff"
                anchorSize={9}
                ignoreStroke
                boundBoxFunc={(oldBox, newBox) =>
                  newBox.width < 10 || newBox.height < 10 ? oldBox : newBox
                }
              />
            </Group>
          </KLayer>
        </Stage>
      )}
      {!readOnly && printSettingsOpen && (
        <PrintSettingsDialog canvas={doc.canvas} pageCount={pageCount} onSave={setCanvas}
          onClose={() => setPrintSettingsOpen(false)} />
      )}
    </div>
  );
}
