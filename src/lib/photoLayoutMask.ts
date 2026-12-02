import type { ShapeMask, ShapePoint } from '@/data/shapePacking';
import type { Rect } from '@/data/types';

export type PhotoOutline =
  | { kind: 'text'; text: string; size: number }
  | { kind: 'polygon'; points: readonly ShapePoint[] };

const gridSize = 96;
const samplesPerCell = 4;

export function regularPolygon(count: number): ShapePoint[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = index * Math.PI * 2 / count - Math.PI / 2;
    return { x: 0.5 + Math.cos(angle) * 0.47, y: 0.5 + Math.sin(angle) * 0.47 };
  });
}

function orientation(a: ShapePoint, b: ShapePoint, c: ShapePoint) {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return Math.abs(cross) < 1e-9 ? 0 : Math.sign(cross);
}

function edgesIntersect(a: ShapePoint, b: ShapePoint, c: ShapePoint, d: ShapePoint) {
  const boxOverlaps = (u: 'x' | 'y') =>
    Math.max(Math.min(a[u], b[u]), Math.min(c[u], d[u])) <=
    Math.min(Math.max(a[u], b[u]), Math.max(c[u], d[u]));
  return boxOverlaps('x') && boxOverlaps('y') &&
    orientation(a, b, c) * orientation(a, b, d) <= 0 &&
    orientation(c, d, a) * orientation(c, d, b) <= 0;
}

export function isSimplePolygon(points: readonly ShapePoint[]) {
  if (points.length < 3 || points.some(({ x, y }) => x < 0 || x > 1 || y < 0 || y > 1 ||
    !Number.isFinite(x) || !Number.isFinite(y))) return false;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 0.001) return false;
    area += a.x * b.y - b.x * a.y;
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (edgesIntersect(a, b, points[j], points[(j + 1) % points.length])) return false;
    }
  }
  return Math.abs(area) > 0.0001;
}

function drawText(ctx: CanvasRenderingContext2D, width: number, height: number, text: string, size: number) {
  ctx.font = '900 100px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const lineHeight = 115;
  const lines = text.split(/\r?\n/).map((line, index) => ({ line, y: index * lineHeight }))
    .filter(({ line }) => line.trim())
    .map((line) => ({ ...line, metrics: ctx.measureText(line.line) }));
  if (!lines.length) return;
  const left = Math.max(...lines.map(({ metrics }) => metrics.actualBoundingBoxLeft));
  const right = Math.max(...lines.map(({ metrics }) => metrics.actualBoundingBoxRight));
  const top = Math.min(...lines.map(({ y, metrics }) => y - metrics.actualBoundingBoxAscent));
  const bottom = Math.max(...lines.map(({ y, metrics }) => y + metrics.actualBoundingBoxDescent));
  const scale = Math.min(width / (left + right), height / (bottom - top)) * size / 100;
  if (!Number.isFinite(scale) || scale <= 0) return;
  ctx.translate((width + (left - right) * scale) / 2, (height - (top + bottom) * scale) / 2);
  ctx.scale(scale, scale);
  for (const { line, y } of lines) ctx.fillText(line, 0, y);
}

export function createShapeMask(area: Rect, outline: PhotoOutline): ShapeMask | null {
  if (outline.kind === 'polygon' && !isSimplePolygon(outline.points)) return null;
  const longSide = Math.max(area.w, area.h);
  const columns = Math.max(1, Math.round(area.w / longSide * gridSize));
  const rows = Math.max(1, Math.round(area.h / longSide * gridSize));
  const canvas = document.createElement('canvas');
  canvas.width = columns * samplesPerCell;
  canvas.height = rows * samplesPerCell;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('A 2D canvas is required to create the photo outline');
  if (outline.kind === 'text') {
    drawText(ctx, canvas.width, canvas.height, outline.text, outline.size);
  } else {
    ctx.beginPath();
    for (const [index, { x, y }] of outline.points.entries()) {
      if (index === 0) ctx.moveTo(x * canvas.width, y * canvas.height);
      else ctx.lineTo(x * canvas.width, y * canvas.height);
    }
    ctx.closePath();
    ctx.fill();
  }
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const cells = new Uint8Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      let covered = true;
      // Keep blocks of photos on the inside of the rasterized outline.
      for (let dy = 0; dy < samplesPerCell && covered; dy++) {
        for (let dx = 0; dx < samplesPerCell; dx++) {
          const pixel = (y * samplesPerCell + dy) * canvas.width + x * samplesPerCell + dx;
          if (data[pixel * 4 + 3] < 250) {
            covered = false;
            break;
          }
        }
      }
      cells[y * columns + x] = covered ? 1 : 0;
    }
  }
  return cells.some(Boolean) ? { columns, rows, cells } : null;
}
