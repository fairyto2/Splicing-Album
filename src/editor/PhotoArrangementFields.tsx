import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { RectangleOrder } from '@/data/photoArrangement';
import type { ShapePoint } from '@/data/shapePacking';
import type { LibraryImage } from '@/data/types';
import { useT } from '@/i18n';
import { regularPolygon } from '@/lib/photoLayoutMask';

export type ArrangementMode = 'rectangle' | 'text' | 'polygon';

export interface ArrangementSettings {
  gapMM: number;
  order: RectangleOrder;
  uniformity: number;
  preferredPhoto: string;
  text: string;
  textSize: number;
  points: ShapePoint[];
  repeat: boolean;
}

export const defaultArrangementSettings: ArrangementSettings = {
  gapMM: 3,
  order: 'automatic',
  uniformity: 60,
  preferredPhoto: '',
  text: '',
  textSize: 100,
  points: regularPolygon(6),
  repeat: true,
};

const rectangleOrders: RectangleOrder[] = ['automatic', 'ordered', 'singleColumn', 'singleRow'];

function PolygonEditor({ points, aspect, onChange }: {
  points: ShapePoint[];
  aspect: number;
  onChange(points: ShapePoint[]): void;
}) {
  const { t } = useT();
  const surface = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(0);
  const clamp = (value: number) => Math.min(1, Math.max(0, value));

  const move = (index: number, position: ShapePoint) => {
    onChange(points.map((point, i) => i === index
      ? { x: clamp(position.x), y: clamp(position.y) }
      : point));
  };

  const movePointer = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !surface.current) return;
    const { x, y, width, height } = surface.current.getBoundingClientRect();
    move(index, { x: (event.clientX - x) / width, y: (event.clientY - y) / height });
  };

  const moveKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const offsets: Record<string, ShapePoint> = {
      ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step },
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    move(index, { x: points[index].x + offset.x, y: points[index].y + offset.y });
  };

  const addPoint = () => {
    const start = Math.min(selected, points.length - 1);
    const a = points[start];
    const b = points[(start + 1) % points.length];
    const next = [...points];
    next.splice(start + 1, 0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    setSelected(start + 1);
    onChange(next);
  };

  const removePoint = () => {
    const next = points.filter((_, index) => index !== selected);
    setSelected(Math.min(selected, next.length - 1));
    onChange(next);
  };

  const outline = points.map(({ x, y }) => `${x * 100}% ${y * 100}%`).join(', ');
  return (
    <div className="auto-polygon-editor">
      <div className="auto-polygon-shape" ref={surface} role="group" aria-label={t('auto.polygonShape')}
        style={{ aspectRatio: aspect, width: `min(100%, ${Math.min(270, aspect * 170)}px)` }}>
        <div className="auto-polygon-fill" style={{ clipPath: `polygon(${outline})` }} />
        {points.map(({ x, y }, index) => (
          <button key={index} type="button" className="auto-vertex" aria-pressed={selected === index}
            aria-label={t('auto.vertex', { index: index + 1 })}
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
            onFocus={() => setSelected(index)}
            onPointerDown={(event) => {
              setSelected(index);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => movePointer(event, index)}
            onKeyDown={(event) => moveKey(event, index)} />
        ))}
      </div>
      <div className="auto-layout-buttons">
        <button type="button" onClick={addPoint}>{t('auto.addVertex')}</button>
        <button type="button" disabled={points.length <= 3} onClick={removePoint}>{t('auto.removeVertex')}</button>
        <button type="button" onClick={() => onChange(regularPolygon(points.length))}>{t('auto.resetPolygon')}</button>
      </div>
    </div>
  );
}

export function PolygonSettings({ settings, aspect, onChange, onOpen }: {
  settings: ArrangementSettings;
  aspect: number;
  onChange(settings: ArrangementSettings): void;
  onOpen(): void;
}) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => {
        onOpen();
        dialog.current?.showModal();
      }}>{t('auto.editPolygon')}</button>
      <dialog ref={dialog} className="modal auto-polygon-dialog" aria-labelledby={title}>
        <h2 id={title}>{t('auto.editPolygon')}</h2>
        <PolygonEditor points={settings.points} aspect={aspect} onChange={(points) => onChange({ ...settings, points })} />
        <label className="auto-repeat">
          <input type="checkbox" checked={settings.repeat} onChange={(e) => onChange({ ...settings, repeat: e.currentTarget.checked })} />
          {t('auto.repeat')}
        </label>
        <form method="dialog" className="modal-actions">
          <button className="primary" type="submit">{t('common.done')}</button>
        </form>
      </dialog>
    </>
  );
}

export function PhotoArrangementFields({ mode, settings, photos, onChange }: {
  mode: ArrangementMode;
  settings: ArrangementSettings;
  photos: LibraryImage[];
  onChange(settings: ArrangementSettings): void;
}) {
  const { t } = useT();
  const update = (changes: Partial<ArrangementSettings>) => onChange({ ...settings, ...changes });
  return (
    <fieldset className="auto-arrangement-fields">
      <legend>{t('auto.arrangementSettings')}</legend>
      {mode === 'rectangle' && (
        <>
          <label>
            {t('auto.order')}
            <select value={settings.order} onChange={(e) => update({ order: e.currentTarget.value as RectangleOrder })}>
              {rectangleOrders.map((order) => <option key={order} value={order}>{t(`auto.${order}`)}</option>)}
            </select>
          </label>
          <label>
            {t('auto.uniformity')} <output>{settings.uniformity}%</output>
            <input type="range" min={0} max={100} value={settings.uniformity}
              aria-label={t('auto.uniformity')}
              onChange={(e) => update({ uniformity: e.currentTarget.valueAsNumber })} />
          </label>
        </>
      )}
      {mode === 'text' && (
        <>
          <label>
            {t('auto.outlineText')}
            <textarea rows={2} placeholder="LOVE" value={settings.text}
              onChange={(e) => update({ text: e.currentTarget.value })} />
          </label>
          <label>
            {t('auto.outlineSize')} <output>{settings.textSize}%</output>
            <input type="range" min={30} max={100} value={settings.textSize}
              aria-label={t('auto.outlineSize')}
              onChange={(e) => update({ textSize: e.currentTarget.valueAsNumber })} />
          </label>
        </>
      )}
      <label>
        {t('auto.preferredPhoto')}
        <select value={photos.some(({ id }) => id === settings.preferredPhoto) ? settings.preferredPhoto : ''}
          onChange={(e) => update({ preferredPhoto: e.currentTarget.value })}>
          <option value="">{t('auto.noPreferredPhoto')}</option>
          {photos.map((photo, index) => (
            <option value={photo.id} key={photo.id}>{photo.name ?? t('auto.photo', { index: index + 1 })}</option>
          ))}
        </select>
      </label>
      {mode === 'text' && (
        <label className="auto-repeat">
          <input type="checkbox" checked={settings.repeat} onChange={(e) => update({ repeat: e.currentTarget.checked })} />
          {t('auto.repeat')}
        </label>
      )}
    </fieldset>
  );
}
