import { useCallback, useEffect, useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent } from 'react';
import { Group, Layer as KLayer, Line, Rect, Stage, Transformer } from 'react-konva';
import type Konva from 'konva';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import type { Layer as LayerT } from '@/data/types';
import { spreadViewBounds } from '@/data/album';
import { mmToPx, toFrameLocal, zoomPlacement, type Point } from '@/data/geometry';
import { PhotoLayer } from './PhotoLayer';
import { usePhotoReframe } from './usePhotoReframe';
import { TextLayer } from './TextLayer';

interface Props {
  onChoosePhoto?(layerId: string): void;
}

/** Hit-test a canvas-space point against a layer's (possibly rotated) frame. */
function pointInLayerFrame(point: Point, layer: LayerT): boolean {
  const { x, y } = toFrameLocal(point, layer);
  return x >= 0 && x <= layer.frame.w && y >= 0 && y <= layer.frame.h;
}

export function CanvasStage({ onChoosePhoto }: Props) {
  const spread = useEditorStore(selectActiveSpread);
  const view = useEditorStore((s) => s.spreadView);
  const doc = spread.document;
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const library = useEditorStore((s) => s.library);
  const selectLayer = useEditorStore((s) => s.selectLayer);
  const setLayerPlacement = useEditorStore((s) => s.setLayerPlacement);
  const fillSlot = useEditorStore((s) => s.fillSlot);
  const { t } = useT();

  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);

  const trRef = useRef<Konva.Transformer>(null);
  const nodesRef = useRef<Map<string, Konva.Rect>>(new Map());
  const registerNode = useCallback((id: string, node: Konva.Rect | null) => {
    if (node) nodesRef.current.set(id, node);
    else nodesRef.current.delete(id);
  }, []);

  const { w: dw, h: dh } = spreadViewBounds(spread, 'spread');
  const bounds = spreadViewBounds(spread, view);
  const { x: viewX, w: viewWidth } = bounds;
  const bleedPx = mmToPx(doc.canvas.bleedMM, doc.canvas.dpi);
  const singleSide = spread.pageCount === 2 && view !== 'spread';
  const clipX = viewX - (view === 'left' ? bleedPx : 0);
  const clipWidth = viewWidth + bleedPx;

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
    if (vp.w && vp.h && viewWidth && dh) {
      const fit = Math.min(vp.w / viewWidth, vp.h / dh) * 0.9;
      if (Number.isFinite(fit) && fit > 0) setZoom(fit);
    }
  }, [vp.w, vp.h, viewWidth, dh, view]);

  const offsetX = (vp.w - viewWidth * zoom) / 2 - viewX * zoom;
  const offsetY = (vp.h - dh * zoom) / 2;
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
  const layerAt = (point: Point, matches: (layer: LayerT) => boolean = () => true): LayerT | undefined => {
    if (singleSide && (
      point.x < clipX || point.x > clipX + clipWidth || point.y < -bleedPx || point.y > dh + bleedPx
    )) return;
    for (let index = sorted.length - 1; index >= 0; index--) {
      const layer = sorted[index];
      if (matches(layer) && pointInLayerFrame(point, layer)) return layer;
    }
  };
  const { preview, handlers } = usePhotoReframe({
    enabled: doc.frameLocked, spreadId: spread.id, zoom, stageRef, toCanvasPoint, layerAt,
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

  // Drop a library image onto a frame to fill it.
  const handleDrop = (e: ReactDragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('application/x-library-id') || e.dataTransfer.getData('text/plain');
    if (!id) return;
    const item = library.find((i) => i.id === id);
    if (!item) return;
    const point = toCanvasPoint(e.clientX, e.clientY);
    const slot = point && layerAt(point, (layer) => !layer.text);
    if (!slot) return;
    fillSlot(slot.id, item.src, item.w, item.h);
    selectLayer(slot.id);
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
      data-crop-locked={doc.frameLocked ? '' : undefined}
      {...handlers}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={handleDrop}
    >
      {onChoosePhoto && selected && (
        <button type="button" className="choose-frame-photo" onClick={() => onChoosePhoto(selected.id)}>
          {t(selected.imageSrc ? 'canvas.replacePhoto' : 'canvas.choosePhoto')}
        </button>
      )}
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
              clip={singleSide ? { x: clipX, y: -bleedPx, width: clipWidth, height: dh + bleedPx * 2 } : undefined}
            >
              <Rect
                name="background"
                x={0}
                y={0}
                width={dw}
                height={dh}
                fill="#ffffff"
                shadowBlur={24 / zoom}
                shadowColor="rgba(0,0,0,0.45)"
                shadowOffsetX={0}
                shadowOffsetY={4 / zoom}
              />
              {bleedPx > 0 && (
                <Rect
                  name="guide"
                  x={-bleedPx}
                  y={-bleedPx}
                  width={dw + bleedPx * 2}
                  height={dh + bleedPx * 2}
                  stroke="#ff5a5a"
                  strokeWidth={1 / zoom}
                  dash={[6 / zoom, 4 / zoom]}
                  listening={false}
                />
              )}

              {sorted.map((layer) => {
                const props = {
                  layer, selected: layer.id === selectedLayerId, zoom, frameLocked: doc.frameLocked, registerNode,
                };
                return layer.text ? (
                  <TextLayer key={layer.id} {...props} text={layer.text} dpi={doc.canvas.dpi} />
                ) : <PhotoLayer key={layer.id} {...props}
                  previewPlacement={doc.frameLocked && preview?.layerId === layer.id ? preview.placement : undefined} />;
              })}

              {spread.pageCount === 2 && !singleSide && (
                <Line points={[dw / 2, 0, dw / 2, dh]} stroke="#4f80d4" strokeWidth={1 / zoom}
                  dash={[6 / zoom, 4 / zoom]} listening={false} />
              )}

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
    </div>
  );
}
