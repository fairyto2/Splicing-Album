import { useEffect, useRef } from 'react';
import { Group, Rect, Shape } from 'react-konva';
import type Konva from 'konva';
import type { Layer, TextContent } from '@/data/types';
import { drawText } from '@/lib/drawText';
import { useEditorStore } from '@/state/editorStore';

interface Props {
  layer: Layer;
  text: TextContent;
  dpi: number;
  selected: boolean;
  zoom: number;
  frameLocked: boolean;
  registerNode: (id: string, node: Konva.Rect | null) => void;
}

export function TextLayer({ layer, text, dpi, selected, zoom, frameLocked, registerNode }: Props) {
  const rectRef = useRef<Konva.Rect>(null);
  const selectLayer = useEditorStore((s) => s.selectLayer);
  const updateLayerFrame = useEditorStore((s) => s.updateLayerFrame);
  const { w, h, x, y } = layer.frame;
  const centerX = x + w / 2;
  const centerY = y + h / 2;

  useEffect(() => {
    if (!frameLocked) registerNode(layer.id, rectRef.current);
    return () => registerNode(layer.id, null);
  }, [layer.id, registerNode, frameLocked]);

  const onSelect = () => selectLayer(layer.id);
  const commitFrame = (event: Konva.KonvaEventObject<Event>) => {
    const node = event.currentTarget as Konva.Rect;
    const width = node.width() * node.scaleX();
    const height = node.height() * node.scaleY();
    node.scale({ x: 1, y: 1 });
    node.size({ width, height });
    updateLayerFrame(layer.id, { x: node.x() - width / 2, y: node.y() - height / 2, w: width, h: height });
  };

  return (
    <>
      <Group x={centerX} y={centerY} rotation={layer.rotation} listening={false}>
        <Group x={-w / 2} y={-h / 2} clip={{ x: 0, y: 0, width: w, height: h }}>
          <Shape
            width={w}
            height={h}
            opacity={layer.opacity}
            sceneFunc={(context) => drawText(context, text, layer.frame, dpi)}
          />
        </Group>
      </Group>
      <Rect
        ref={rectRef}
        x={centerX}
        y={centerY}
        offsetX={w / 2}
        offsetY={h / 2}
        rotation={layer.rotation}
        width={w}
        height={h}
        fill="rgba(0, 0, 0, 0)"
        stroke={selected ? '#2d7ff9' : text.value ? undefined : '#7d8188'}
        strokeWidth={1 / zoom}
        dash={selected ? undefined : [6 / zoom, 4 / zoom]}
        draggable={!frameLocked}
        onMouseDown={onSelect}
        onTap={onSelect}
        onDragEnd={commitFrame}
        onTransformEnd={commitFrame}
      />
    </>
  );
}
