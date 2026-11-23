import { Group, Line, Rect } from 'react-konva';
import { printGuideGeometry } from '@/data/printGeometry';
import type { CanvasSpec } from '@/data/types';

interface Props {
  canvas: CanvasSpec;
  pageCount: 1 | 2;
  zoom: number;
}

export function PrintGuides({ canvas, pageCount, zoom }: Props) {
  const { trim, bleed, safety, bindingLines, fold } = printGuideGeometry(canvas, pageCount);
  const dash = [6 / zoom, 4 / zoom];
  const dots = [2 / zoom, 4 / zoom];

  return (
    <Group listening={false}>
      {canvas.bleedMM > 0 && (
        <Rect x={bleed.x} y={bleed.y} width={bleed.w} height={bleed.h}
          stroke="#ff5757" strokeWidth={1 / zoom} dash={dash} />
      )}
      <Rect x={trim.x} y={trim.y} width={trim.w} height={trim.h}
        stroke="#666a76" strokeWidth={1 / zoom} />
      {safety.map((area) => (
        <Rect key={area.x} x={area.x} y={area.y} width={area.w} height={area.h}
          stroke="#079277" strokeWidth={1 / zoom} dash={dash} />
      ))}
      {bindingLines.map((x) => (
        <Line key={x} points={[x, 0, x, trim.h]} stroke="#a44de0" strokeWidth={1 / zoom} dash={dots} />
      ))}
      {fold !== null && (
        <Line points={[fold, 0, fold, trim.h]} stroke="#a44de0" strokeWidth={1 / zoom} />
      )}
    </Group>
  );
}
