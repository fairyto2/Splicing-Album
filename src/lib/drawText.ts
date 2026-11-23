import type { Rect, TextContent } from '@/data/types';

type TextContext = Pick<CanvasRenderingContext2D, 'font' | 'fillStyle' | 'textBaseline' | 'textAlign'
  | 'direction' | 'measureText' | 'fillText'>;

const FONT_FAMILY = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
const words = new Intl.Segmenter('zh', { granularity: 'word' });
const graphemes = new Intl.Segmenter('zh', { granularity: 'grapheme' });

function* wrapText(value: string, width: number, measure: (text: string) => number): Generator<string> {
  for (const paragraph of value.split(/\r\n?|\n/)) {
    let line = '';
    for (const { segment } of words.segment(paragraph)) {
      if (measure(line + segment) <= width) {
        line += segment;
        continue;
      }
      if (line.trimEnd()) yield line.trimEnd();
      line = '';
      const word = segment.trimStart();
      if (measure(word) <= width) {
        line = word;
        continue;
      }
      for (const { segment: letter } of graphemes.segment(word)) {
        if (line && measure(line + letter) > width) {
          yield line;
          line = '';
        }
        line += letter;
      }
    }
    yield line.trimEnd();
  }
}

/** Draw in design pixels, inside a clip already applied by the caller. */
export function drawText(ctx: TextContext, text: TextContent, frame: Pick<Rect, 'w' | 'h'>, dpi: number): void {
  if (!text.value || frame.w <= 0 || frame.h <= 0) return;
  const size = text.fontSizePt * dpi / 72;
  const lineHeight = size * 1.25;
  ctx.font = `${text.role === 'title' ? 700 : 400} ${size}px ${FONT_FAMILY}`;
  ctx.fillStyle = text.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.direction = 'ltr';

  let y = 0;
  for (const line of wrapText(text.value, frame.w, (value) => ctx.measureText(value).width)) {
    if (y >= frame.h) break;
    if (line) ctx.fillText(line, 0, y);
    y += lineHeight;
  }
}
