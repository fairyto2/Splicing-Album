import { useMemo, useState } from 'react';
import { planAlbumLayout, type PlannedPage } from '@/data/automaticLayout';
import { builtInTemplates } from '@/data/template';
import { useT } from '@/i18n';
import { useEditorStore } from '@/state/editorStore';
import { SpreadThumbnail } from './SpreadThumbnail';

interface Props {
  onClose(): void;
}

const builtIn = builtInTemplates();

export function AutomaticLayoutDialog({ onClose }: Props) {
  const library = useEditorStore((s) => s.library);
  const custom = useEditorStore((s) => s.userTemplates);
  const appendSpreads = useEditorStore((s) => s.appendSpreads);
  const { t } = useT();
  const templates = useMemo(() => [...builtIn, ...custom], [custom]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [selectedTemplates, setTemplates] = useState(() => new Set(templates.map((_, index) => index)));
  const [maximum, setMaximum] = useState(3);
  const [plan, setPlan] = useState<PlannedPage[] | null>(null);
  const libraryById = new Map(library.map((item) => [item.id, item]));
  const selected = photos.map((id) => libraryById.get(id)).filter((photo) => photo !== undefined);
  const eligible = templates.filter((template, index) => selectedTemplates.has(index) &&
    template.slots.length > 0 && template.slots.length <= maximum);

  const updatePhotos = (ids: string[]) => {
    setPhotos(ids);
    setPlan(null);
  };
  const movePhoto = (index: number, target: number) => {
    const order = [...photos];
    [order[index], order[target]] = [order[target], order[index]];
    updatePhotos(order);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <section className="modal auto-layout" role="dialog" aria-modal="true"
        aria-label={t('auto.title')} onClick={(event) => event.stopPropagation()}>
        <h2>{t('auto.title')}</h2>
        <label>
          {t('auto.maximum')}
          <input type="number" min={1} value={maximum} onChange={(e) => {
            setMaximum(Number(e.target.value));
            setPlan(null);
          }} />
        </label>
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
          <fieldset>
            <legend>{t('auto.templates')}</legend>
            <div className="auto-layout-list">
              {templates.map((template, index) => (
                <label key={`${index}:${template.name}`} className="auto-option">
                  <input type="checkbox" checked={selectedTemplates.has(index)} onChange={(e) => {
                    const next = new Set(selectedTemplates);
                    if (e.target.checked) next.add(index);
                    else next.delete(index);
                    setTemplates(next);
                    setPlan(null);
                  }} />
                  <span>{t('auto.template', { name: template.name, count: template.slots.length })}</span>
                </label>
              ))}
            </div>
            {eligible.length === 0 && <p className="hint">{t('auto.noTemplates')}</p>}
          </fieldset>
        </div>
        {plan && (
          <>
            <h3>{t('auto.previewCount', { count: plan.length })}</h3>
            <ol className="auto-page-previews">
              {plan.map(({ spread, photos: pagePhotos }, index) => (
                <li key={spread.id}>
                  <SpreadThumbnail doc={spread.document} />
                  <span>{t('auto.pagePhotos', { page: index + 1, count: pagePhotos.length })}</span>
                  <small>{pagePhotos.map((photo) => photo.name ?? t('auto.photo', {
                    index: selected.indexOf(photo) + 1,
                  })).join(', ')}</small>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="modal-actions">
          <button onClick={onClose}>{t('common.cancel')}</button>
          <button disabled={!selected.length || !eligible.length || !Number.isInteger(maximum)}
            onClick={() => setPlan(planAlbumLayout(selected, eligible, maximum))}>
            {t('auto.preview')}
          </button>
          <button className="primary" disabled={!plan?.length} onClick={() => {
            if (!plan?.length) return;
            appendSpreads(plan.map(({ spread }) => spread), true);
            onClose();
          }}>{t('auto.apply')}</button>
        </div>
      </section>
    </div>
  );
}
