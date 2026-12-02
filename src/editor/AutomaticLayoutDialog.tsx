import { useMemo, useState } from 'react';
import { planAlbumLayout, type PlannedPage } from '@/data/automaticLayout';
import { photoArrangementArea, planPhotoArrangement, type ArrangementRegion } from '@/data/photoArrangement';
import { builtInTemplates } from '@/data/template';
import { useT } from '@/i18n';
import { createShapeMask } from '@/lib/photoLayoutMask';
import { selectActiveSpread, useEditorStore } from '@/state/editorStore';
import { AutoLayoutBackground, useAutoLayoutBackground } from './AutoLayoutBackground';
import { defaultArrangementSettings, PhotoArrangementFields, type ArrangementMode } from './PhotoArrangementFields';
import { SpreadThumbnail } from './SpreadThumbnail';

interface Props {
  onClose(): void;
}

const builtIn = builtInTemplates();
type LayoutMode = 'template' | ArrangementMode;
const modes: LayoutMode[] = ['template', 'rectangle', 'text', 'polygon'];

export function AutomaticLayoutDialog({ onClose }: Props) {
  const library = useEditorStore((s) => s.library);
  const custom = useEditorStore((s) => s.userTemplates);
  const appendSpreads = useEditorStore((s) => s.appendSpreads);
  const spread = useEditorStore(selectActiveSpread);
  const view = useEditorStore((s) => s.spreadView);
  const { t } = useT();
  const templates = useMemo(() => [...builtIn, ...custom], [custom]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [selectedTemplates, setTemplates] = useState(() => new Set(templates.map((_, index) => index)));
  const [mode, setMode] = useState<LayoutMode>('template');
  const [limits, setLimits] = useState<Record<LayoutMode, number>>({
    template: 3, rectangle: 6, text: 36, polygon: 36,
  });
  const [settings, setSettings] = useState(defaultArrangementSettings);
  const [plan, setPlan] = useState<PlannedPage[] | null>(null);
  const [variation, setVariation] = useState(0);
  const [error, setError] = useState('');
  const backdrop = useAutoLayoutBackground();
  const { background } = backdrop;
  const previewPages = useMemo(() => background && plan ? plan.map((page) => ({
    ...page,
    spread: { ...page.spread, document: { ...page.spread.document, background } },
  })) : plan, [background, plan]);

  const clearPreview = () => {
    setPlan(null);
    setError('');
    setVariation(0);
  };
  const maximum = limits[mode];
  const libraryById = new Map(library.map((item) => [item.id, item]));
  const selected = photos.map((id) => libraryById.get(id)).filter((photo) => photo !== undefined);
  const eligible = templates.filter((template, index) => selectedTemplates.has(index) &&
    template.slots.length > 0 && template.slots.length <= maximum);

  const canvas = { ...spread.document.canvas, widthMM: spread.document.canvas.widthMM / spread.pageCount };
  if (spread.pageCount === 2 && view !== 'spread') canvas.bindingEdge = view === 'left' ? 'right' : 'left';
  const area = photoArrangementArea(canvas);
  const validMaximum = Number.isSafeInteger(maximum) && maximum >= 1;
  const canPreview = backdrop.ready && selected.length > 0 && validMaximum && (mode === 'template'
    ? eligible.length > 0
    : Number.isFinite(settings.gapMM) && settings.gapMM >= 0 && (mode !== 'text' || !!settings.text.trim()));
  const canVary = mode !== 'template' && (mode === 'rectangle'
    ? Math.min(maximum, selected.length) > 1 && (settings.order === 'automatic' || settings.order === 'ordered')
    : selected.length > 1 || settings.repeat);

  const updatePhotos = (ids: string[]) => {
    setPhotos(ids);
    clearPreview();
  };
  const movePhoto = (index: number, target: number) => {
    const order = [...photos];
    [order[index], order[target]] = [order[target], order[index]];
    updatePhotos(order);
  };

  const preview = (nextVariation = 0) => {
    if (mode === 'template') {
      setPlan(planAlbumLayout(selected, eligible, maximum));
      return;
    }
    setError('');
    if (!area) {
      setError(t('auto.invalidPage'));
      return;
    }
    let region: ArrangementRegion;
    if (mode === 'rectangle') {
      region = { kind: 'rectangle', order: settings.order, uniformity: settings.uniformity / 100 };
    } else {
      const mask = createShapeMask(area, mode === 'text'
        ? { kind: 'text', text: settings.text, size: settings.textSize }
        : { kind: 'polygon', points: settings.points });
      if (!mask) {
        setError(t(mode === 'text' ? 'auto.invalidText' : 'auto.invalidPolygon'));
        return;
      }
      region = { kind: 'shape', mask, repeat: settings.repeat };
    }
    const next = planPhotoArrangement(selected, {
      canvas, maximumPerPage: maximum, region, gapMM: settings.gapMM,
      preferredPhoto: settings.preferredPhoto, variation: nextVariation,
    });
    if (!next?.length) {
      setError(t(nextVariation ? 'auto.noAlternative' : 'auto.noSpace'));
      setVariation(nextVariation);
      return;
    }
    setPlan(next);
    setVariation(nextVariation);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <section className="modal auto-layout" role="dialog" aria-modal="true"
        aria-label={t('auto.title')} onClick={(event) => event.stopPropagation()}>
        <h2>{t('auto.title')}</h2>
        <div className="auto-layout-options">
          <label>
            {t('auto.mode')}
            <select value={mode} onChange={(e) => {
              setMode(e.currentTarget.value as LayoutMode);
              clearPreview();
            }}>
              {modes.map((choice) => <option key={choice} value={choice}>{t(`auto.${choice}Mode`)}</option>)}
            </select>
          </label>
          <label>
            {t('auto.maximum')}
            <input type="number" min={1} value={Number.isFinite(maximum) ? maximum : ''} onChange={(e) => {
              setLimits({ ...limits, [mode]: e.currentTarget.valueAsNumber });
              clearPreview();
            }} />
          </label>
        </div>
        <AutoLayoutBackground options={backdrop} />
        <div className="auto-layout-options">
          <fieldset>
            <legend>{t('auto.photos')}</legend>
            <div className="auto-layout-buttons">
              <button onClick={() => updatePhotos(library.map((photo) => photo.id))}>{t('auto.selectAll')}</button>
              <button onClick={() => updatePhotos([])}>{t('common.clear')}</button>
            </div>
            <div className="auto-layout-list">
              {library.map((photo, index) => {
                const order = photos.indexOf(photo.id);
                const name = photo.name ?? t('auto.photo', { index: index + 1 });
                return (
                  <div className="auto-option" key={photo.id}>
                    <label>
                      <input type="checkbox" checked={order >= 0} onChange={(e) => updatePhotos(e.target.checked
                        ? [...photos, photo.id]
                        : photos.filter((id) => id !== photo.id))} />
                      <img src={photo.src} alt="" loading="lazy" />
                      <span>{name}</span>
                    </label>
                    {order >= 0 && <span>{order + 1}</span>}
                    {order > 0 && (
                      <button aria-label={t('auto.earlier', { name })} onClick={() => movePhoto(order, order - 1)}>↑</button>
                    )}
                    {order >= 0 && order < photos.length - 1 && (
                      <button aria-label={t('auto.later', { name })} onClick={() => movePhoto(order, order + 1)}>↓</button>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
          {mode === 'template' ? <fieldset>
            <legend>{t('auto.templates')}</legend>
            <div className="auto-layout-list">
              {templates.map((template, index) => (
                <label key={`${index}:${template.name}`} className="auto-option">
                  <input type="checkbox" checked={selectedTemplates.has(index)} onChange={(e) => {
                    const next = new Set(selectedTemplates);
                    if (e.target.checked) next.add(index);
                    else next.delete(index);
                    setTemplates(next);
                    clearPreview();
                  }} />
                  <span>{t('auto.template', { name: template.name, count: template.slots.length })}</span>
                </label>
              ))}
            </div>
            {eligible.length === 0 && <p className="hint">{t('auto.noTemplates')}</p>}
          </fieldset> : (
            <PhotoArrangementFields mode={mode} photos={selected} settings={settings}
              aspect={area ? area.w / area.h : canvas.widthMM / canvas.heightMM}
              onChange={(next) => {
                setSettings(next);
                clearPreview();
              }} />
          )}
        </div>
        {error && <p className="auto-layout-error" role="alert">{error}</p>}
        {previewPages && (
          <>
            <div className="auto-preview-header">
              <h3>{t('auto.previewCount', { count: previewPages.length })}</h3>
              {canVary && (
                <button disabled={!backdrop.ready} onClick={() => preview(variation + 1)}>{t('auto.another')}</button>
              )}
            </div>
            <ol className="auto-page-previews">
              {previewPages.map(({ spread, photos: pagePhotos }, index) => (
                <li key={spread.id}>
                  <SpreadThumbnail doc={spread.document} large={mode !== 'template'} />
                  <span>{t('auto.pagePhotos', { page: index + 1, count: pagePhotos.length })}</span>
                  <small>{[...new Set(pagePhotos)].map((photo) => photo.name ?? t('auto.photo', {
                    index: selected.indexOf(photo) + 1,
                  })).join(', ')}</small>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="modal-actions">
          <button onClick={onClose}>{t('common.cancel')}</button>
          <button disabled={!canPreview} onClick={() => preview()}>
            {t('auto.preview')}
          </button>
          <button className="primary" disabled={!previewPages?.length || !backdrop.ready} onClick={() => {
            if (!previewPages?.length || !backdrop.ready) return;
            appendSpreads(previewPages.map(({ spread }) => spread), true);
            backdrop.keepPhoto();
            onClose();
          }}>{t('auto.apply')}</button>
        </div>
      </section>
    </div>
  );
}
