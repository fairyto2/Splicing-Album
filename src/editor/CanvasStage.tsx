import { useEffect, useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent } from 'react';
import { Group, Layer as KLayer, Rect, Stage, Transformer } from 'react-konva';
import type Konva from 'konva';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import type { Layer as LayerT } from '@/data/types';
import { spreadViewBounds } from '@/data/album';
import { zoomPlacement } from '@/data/geometry';
import { printBounds } from '@/data/printGeometry';
import { PhotoLayer } from './PhotoLayer';
import { PrintGuides } from './PrintGuides';
import { PrintSettingsDialog } from './PrintSettingsDialog';

/** Transform a canvas-space point into a layer's unrotated frame-local space. */
function toFrameLocal(x: number, y: number, layer: LayerT): { x: number; y: number } {
  const f = layer.frame;
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h / 2;
  const a = (-layer.rotation * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

/** Hit-test a canvas-space point against a layer's (possibly rotated) frame. */
function pointInLayerFrame(x: number, y: number, layer: LayerT): boolean {
  const f = layer.frame;
  const p = toFrameLocal(x, y, layer);
  return p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h;
}

export function CanvasStage() {
  const spread = useEditorStore(selectActiveSpread);
  const view = useEditorStore((s) => s.spreadView);
  const doc = spread.document;
  const { pageCount } = spread;
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const library = useEditorStore((s) => s.library);
  const selectLayer = useEditorStore((s) => s.selectLayer);
  const setLayerPlacement = useEditorStore((s) => s.setLayerPlacement);
  const fillSlot = useEditorStore((s) => s.fillSlot);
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
  const registerNode = (id: string, node: Konva.Rect | null) => {
    if (node) nodesRef.current.set(id, node);
    else nodesRef.current.delete(id);
  };

  const { bleed } = printBounds(doc.canvas);
  const { x: viewX, w: viewWidth } = spreadViewBounds(spread, view);
  const singleSide = pageCount === 2 && view !== 'spread';
  const clipX = view === 'left' ? bleed.x : viewX;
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

  const offsetX = (vp.w - clipWidth * zoom) / 2 - (singleSide ? clipX : bleed.x) * zoom;
  const offsetY = (vp.h - bleed.h * zoom) / 2 - bleed.y * zoom;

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
    e.evt.preventDefault();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const dx = (pointer.x - offsetX) / zoom;
    const dy = (pointer.y - offsetY) / zoom;
    if (singleSide && (dx < clipX || dx > clipX + clipWidth)) return;
    const top = [...doc.layers]
      .sort((a, b) => b.zIndex - a.zIndex)
      .find((l) => l.imageW > 0 && pointInLayerFrame(dx, dy, l));
    if (!top) return;
    const factor = e.evt.deltaY < 0 ? 1.1 : 1 / 1.1;
    // Anchor in the layer's unrotated frame-local space so the zoom stays under
    // the cursor even when the layer is rotated.
    const local = toFrameLocal(dx, dy, top);
    const np = zoomPlacement(
      top.placement,
      top.imageW,
      top.imageH,
      top.frame,
      factor,
      local.x - top.frame.x,
      local.y - top.frame.y,
    );
    setLayerPlacement(top.id, np);
  };

  // Drop a library image onto a frame to fill it.
  const handleDrop = (e: ReactDragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('application/x-library-id') || e.dataTransfer.getData('text/plain');
    if (!id) return;
    const item = library.find((i) => i.id === id);
    if (!item) return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.container().getBoundingClientRect();
    const dx = (e.clientX - rect.left - offsetX) / zoom;
    const dy = (e.clientY - rect.top - offsetY) / zoom;
    if (singleSide && (dx < clipX || dx > clipX + clipWidth)) return;
    const slot = [...doc.layers]
      .sort((a, b) => b.zIndex - a.zIndex)
      .find((l) => pointInLayerFrame(dx, dy, l));
    if (!slot) return;
    fillSlot(slot.id, item.src, item.w, item.h);
    selectLayer(slot.id);
  };

  const sorted = [...doc.layers].sort((a, b) => a.zIndex - b.zIndex);

  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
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
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={handleDrop}
    >
      <div className="print-controls">
        <button type="button" aria-pressed={guidesVisible} onClick={() => setGuidesVisible(!guidesVisible)}>
          {t('print.guides')}
        </button>
        <button type="button" onClick={() => setPrintSettingsOpen(true)}>{t('print.settings')}</button>
      </div>
      <div className="zoom-controls">
        <button onClick={() => setZoom((z) => Math.max(0.05, z * 0.8))} aria-label={t('canvas.zoomOut')}>
          −
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(8, z * 1.25))} aria-label={t('canvas.zoomIn')}>
          +
        </button>
        {doc.frameLocked && <span className="badge">{t('canvas.framesLocked')}</span>}
      </div>

      {vp.w > 0 && vp.h > 0 && (
        <Stage
          ref={stageRef}
          width={vp.w}
          height={vp.h}
          onMouseDown={handleStageMouseDown}
          onWheel={handleWheel}
        >
          <KLayer>
            <Group
              x={offsetX}
              y={offsetY}
              scaleX={zoom}
              scaleY={zoom}
              clip={singleSide ? { x: clipX, y: bleed.y, width: clipWidth, height: bleed.h } : undefined}
            >
              <Rect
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
              />
              <Group clipX={bleed.x} clipY={bleed.y} clipWidth={bleed.w} clipHeight={bleed.h}>
                {sorted.map((layer) => (
                  <PhotoLayer
                    key={layer.id}
                    layer={layer}
                    selected={layer.id === selectedLayerId}
                    zoom={zoom}
                    frameLocked={doc.frameLocked}
                    registerNode={registerNode}
                  />
                ))}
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
      {printSettingsOpen && (
        <PrintSettingsDialog canvas={doc.canvas} pageCount={pageCount} onSave={setCanvas}
          onClose={() => setPrintSettingsOpen(false)} />
      )}
    </div>
  );
}
