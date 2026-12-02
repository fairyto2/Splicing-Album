import type { Rect, TextContent, TextRole, TextStyle } from './types';

export function defaultTextContent(role: TextRole): TextContent {
  return { role, value: '', fontSizePt: role === 'title' ? 24 : 12, color: '#202027' };
}

export function isTextStyle(value: unknown): value is TextStyle {
  return Boolean(value && typeof value === 'object'
    && 'role' in value && (value.role === 'title' || value.role === 'caption')
    && 'fontSizePt' in value && typeof value.fontSizePt === 'number' && Number.isFinite(value.fontSizePt) && value.fontSizePt > 0
    && 'color' in value && typeof value.color === 'string' && /^#[\da-f]{6}$/i.test(value.color));
}

export function isTextContent(value: unknown): value is TextContent {
  return isTextStyle(value) && 'value' in value && typeof value.value === 'string';
}

export function initialTextFrame(bounds: Rect, role: TextRole, count: number, dpi: number): Rect {
  const { x, y, w, h } = bounds;
  const size = defaultTextContent(role).fontSizePt * dpi / 72;
  const height = Math.min(size * 3.75, h * 0.25);
  const inset = Math.min(h * 0.06, size * 2);
  const width = w * (role === 'title' ? 0.88 : 0.40);
  const column = role === 'caption' ? count % 2 : 0;
  const row = role === 'caption' ? Math.floor(count / 2) : count;
  const top = role === 'title' ? inset + row * height : h - inset - (row + 1) * height;
  return {
    x: x + w * 0.06 + column * (w * 0.08 + width),
    y: y + Math.max(0, Math.min(top, h - height)),
    w: width,
    h: height,
  };
}
