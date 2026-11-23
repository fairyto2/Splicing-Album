import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent, RefObject } from 'react';
import type Konva from 'konva';
import { clampPlacement, toFrameLocal, zoomPlacement, type Point } from '@/data/geometry';
import type { ImagePlacement, Layer } from '@/data/types';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';

interface PlacementPreview {
  layerId: string;
  placement: ImagePlacement;
}

interface Motion {
  centre: Point;
  distance: number;
}

interface Gesture {
  spreadId: string;
  layer: Layer;
  surface: HTMLDivElement;
  pointerType: string;
  pointers: Map<number, Point>;
  start: Motion;
  startPlacement: ImagePlacement;
  placement: ImagePlacement;
  moved: boolean;
}

interface Options {
  enabled: boolean;
  spreadId: string;
  zoom: number;
  stageRef: RefObject<Konva.Stage | null>;
  toCanvasPoint(x: number, y: number): Point | null;
  layerAt(point: Point): Layer | undefined;
}

function measure(points: Map<number, Point>): Motion {
  const [first, second] = points.values();
  if (!second) return { centre: first, distance: 0 };
  return {
    centre: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(first.x - second.x, first.y - second.y),
  };
}

function resetAnchor(gesture: Gesture) {
  gesture.start = measure(gesture.pointers);
  gesture.startPlacement = gesture.placement;
}

export function usePhotoReframe({ enabled, spreadId, zoom, stageRef, toCanvasPoint, layerAt }: Options) {
  const active = useRef<Gesture | null>(null);
  const [preview, setPreview] = useState<PlacementPreview | null>(null);

  const cancel = useCallback(() => {
    const gesture = active.current;
    if (!gesture) return;
    active.current = null;
    for (const id of gesture.pointers.keys()) {
      if (gesture.surface.hasPointerCapture(id)) gesture.surface.releasePointerCapture(id);
    }
    setPreview(null);
  }, []);

  useEffect(cancel, [cancel, enabled, spreadId, toCanvasPoint]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled || event.button !== 0 || !stageRef.current?.content.contains(event.target as Node)) return;
    const point = toCanvasPoint(event.clientX, event.clientY);
    if (!point) return;

    const gesture = active.current;
    if (gesture) {
      if (gesture.pointerType !== 'touch' || event.pointerType !== 'touch' || gesture.pointers.size >= 2) return;
      gesture.pointers.set(event.pointerId, toFrameLocal(point, gesture.layer));
      resetAnchor(gesture);
    } else {
      const layer = layerAt(point);
      useEditorStore.getState().selectLayer(layer?.id ?? null);
      if (!layer?.imageSrc || layer.imageW <= 0 || layer.imageH <= 0) return;
      const centre = toFrameLocal(point, layer);
      active.current = {
        spreadId,
        layer,
        surface: event.currentTarget,
        pointerType: event.pointerType,
        pointers: new Map([[event.pointerId, centre]]),
        start: { centre, distance: 0 },
        startPlacement: layer.placement,
        placement: layer.placement,
        moved: false,
      };
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = active.current;
    if (!gesture?.pointers.has(event.pointerId)) return;
    const point = toCanvasPoint(event.clientX, event.clientY);
    if (!point) return;
    gesture.pointers.set(event.pointerId, toFrameLocal(point, gesture.layer));
    const motion = measure(gesture.pointers);
    const { layer, start, startPlacement } = gesture;
    const dx = motion.centre.x - start.centre.x;
    const dy = motion.centre.y - start.centre.y;
    const travel = Math.max(Math.hypot(dx, dy), Math.abs(motion.distance - start.distance));
    if (!gesture.moved && travel * zoom < 3) return;
    gesture.moved = true;

    const { imageW, imageH, frame } = layer;
    const placement = gesture.pointers.size === 2
      ? zoomPlacement(startPlacement, imageW, imageH, frame,
        motion.distance / Math.max(start.distance, 1 / zoom), start.centre.x, start.centre.y, motion.centre)
      : clampPlacement({ ...startPlacement, x: startPlacement.x + dx, y: startPlacement.y + dy },
        imageW, imageH, frame.w, frame.h);
    gesture.placement = placement;
    setPreview({ layerId: layer.id, placement });
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = active.current;
    if (!gesture?.pointers.delete(event.pointerId)) return;
    if (gesture.pointers.size > 0) {
      resetAnchor(gesture);
      return;
    }
    cancel();
    const { layer, placement } = gesture;
    if (!gesture.moved || (
      Math.abs(placement.x - layer.placement.x) < 1e-8 &&
      Math.abs(placement.y - layer.placement.y) < 1e-8 &&
      Math.abs(placement.scale - layer.placement.scale) < 1e-8
    )) return;
    const state = useEditorStore.getState();
    const spread = selectActiveSpread(state);
    if (spread.id === gesture.spreadId && spread.document.frameLocked && spread.document.layers.includes(layer)) {
      state.setLayerPlacement(layer.id, placement);
    }
  };

  const onPointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    if (active.current?.pointers.has(event.pointerId)) cancel();
  };

  return {
    preview,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture: onPointerCancel },
  };
}
