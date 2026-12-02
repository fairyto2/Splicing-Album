import { useEffect, useRef } from 'react';
import { Group, Image as KonvaImage, Rect } from 'react-konva';
import type Konva from 'konva';
import type { ImagePlacement, Layer } from '@/data/types';
import { rectClipFunc } from '@/data/geometry';
import { useImage } from '@/lib/imageCache';
import { useEditorStore } from '@/state/editorStore';

interface Props {
  layer: Layer;
  selected: boolean;
  zoom: number;
  frameLocked: boolean;
  previewPlacement?: ImagePlacement;
  registerNode: (id: string, node: Konva.Rect | null) => void;
}

/**
 * One photo. Two interaction modes:
 *
 *  • Locked (template mode): the fixed frame clips the placement supplied by
 *    the canvas controls. Empty slots show a placeholder.
 *
 *  • Unlocked (free mode): the frame handle is draggable + Transformer-resizable
 *    (the original behaviour).
 *
 * In both modes the image is inside a clipped Group, so visible pixels are
 * always exactly image ∩ frame.
 */
export function PhotoLayer({ layer, selected, zoom, frameLocked, previewPlacement, registerNode }: Props) {
  const img = useImage(layer.imageSrc);
  const rectRef = useRef<Konva.Rect>(null);
  const updateLayerFrame = useEditorStore((s) => s.updateLayerFrame);
  const selectLayer = useEditorStore((s) => s.selectLayer);

  useEffect(() => {
    if (!frameLocked) registerNode(layer.id, rectRef.current ?? null);
    return () => registerNode(layer.id, null);
  }, [layer.id, registerNode, frameLocked]);

  const onSelect = () => selectLayer(layer.id);
  const hasImage = layer.imageW > 0 && !!img;
  const placement = previewPlacement ?? layer.placement;

  // Frame centre in canvas space — the rotation pivot (matches export renderer).
  const cx = layer.frame.x + layer.frame.w / 2;
  const cy = layer.frame.y + layer.frame.h / 2;

  // --- unlocked mode: commit frame move/resize ---
  // The handle uses a centre offset (so it can rotate about its centre), so
  // node.x()/y() is the frame *centre*, not its top-left. Recover the axis-
  // aligned top-left from the centre. Consistent for drag and resize whether
  // or not the layer is rotated (the centre is always the transform pivot).
  const commitFrame = (node: Konva.Rect) => {
    const w = Math.max(1, node.width() * node.scaleX());
    const h = Math.max(1, node.height() * node.scaleY());
    const cx = node.x();
    const cy = node.y();
    node.scaleX(1);
    node.scaleY(1);
    node.width(w);
    node.height(h);
    updateLayerFrame(layer.id, { x: cx - w / 2, y: cy - h / 2, w, h });
  };

  return (
    <>
      {/*
        Outer group rotates the whole layer (frame + clipped image) about the
        frame centre. The inner group holds the clip and content, offset so the
        frame's top-left sits at the outer group's rotation origin. This mirrors
        the export renderer's translate·rotate·translate stack exactly, so the
        visible pixels stay image ∩ frame and WYSIWYG holds.
      */}
      <Group x={cx} y={cy} rotation={layer.rotation}>
        <Group
          x={-layer.frame.w / 2}
          y={-layer.frame.h / 2}
          clipFunc={rectClipFunc(layer.frame) as never}
          listening={false}
        >
          {hasImage ? (
            <KonvaImage
              image={img}
              x={placement.x}
              y={placement.y}
              width={layer.imageW}
              height={layer.imageH}
              scaleX={placement.scale}
              scaleY={placement.scale}
            />
          ) : (
            <Rect
              width={layer.frame.w}
              height={layer.frame.h}
              fill={frameLocked ? '#2a2a33' : '#d9d9d9'}
            />
          )}
        </Group>
      </Group>

      {/* Frame handle / border — rotates with the layer about its centre. */}
      <Rect
        ref={rectRef}
        x={cx}
        y={cy}
        offsetX={layer.frame.w / 2}
        offsetY={layer.frame.h / 2}
        rotation={layer.rotation}
        width={layer.frame.w}
        height={layer.frame.h}
        fill="rgba(0,0,0,0)"
        stroke={selected ? '#2d7ff9' : 'rgba(255,255,255,0.45)'}
        strokeWidth={1 / zoom}
        dash={selected ? undefined : [6 / zoom, 4 / zoom]}
        listening={!frameLocked}
        draggable={!frameLocked}
        onMouseDown={onSelect}
        onTap={onSelect}
        onDragEnd={(e) => commitFrame(e.target as Konva.Rect)}
        onTransformEnd={(e) => commitFrame(e.target as Konva.Rect)}
      />
    </>
  );
}
