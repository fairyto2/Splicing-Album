import { useT } from '@/i18n';
import { AutoLayoutBackground } from './AutoLayoutBackground';
import { PhotoArrangementFields } from './PhotoArrangementFields';
import { SpreadThumbnail } from './SpreadThumbnail';
import { layoutModes, type useAutomaticLayout } from './useAutomaticLayout';

interface Props {
  layout: ReturnType<typeof useAutomaticLayout>;
}

export function AutomaticLayoutTools({ layout }: Props) {
  const { t } = useT();
  const { draft, library, templates, selected, change } = layout;
  if (!draft) return null;

  const { mode } = draft;
  const maximum = draft.limits[mode];
  const photoIds = selected.map(({ id }) => id);
  const movePhoto = (index: number, target: number) => {
    const next = [...photoIds];
    [next[index], next[target]] = [next[target], next[index]];
    change({ photoIds: next });
  };

  return (
    <section id="automatic-layout" className="automatic-layout" aria-label={t('auto.title')}>
      <div className="auto-layout-controls">
        <div className="auto-layout-general">
          <label>
            {t('auto.mode')}
            <select value={mode} onChange={(e) => change({ mode: e.currentTarget.value as typeof mode })}>
              {layoutModes.map((choice) => <option key={choice} value={choice}>{t(`auto.${choice}Mode`)}</option>)}
            </select>
          </label>
          <label>
            {t('auto.maximum')}
            <input type="number" min={1} value={Number.isFinite(maximum) ? maximum : ''} onChange={(e) =>
              change({ limits: { ...draft.limits, [mode]: e.currentTarget.valueAsNumber } })} />
          </label>
          <AutoLayoutBackground options={layout.backdrop} />
        </div>
        <fieldset>
          <legend>{t('auto.photos')}</legend>
          <div className="auto-layout-buttons">
            <button onClick={() => change({ photoIds: library.map((photo) => photo.id) })}>{t('auto.selectAll')}</button>
            <button onClick={() => change({ photoIds: [] })}>{t('common.clear')}</button>
          </div>
          <div className="auto-layout-list">
            {library.map((photo, index) => {
              const order = selected.indexOf(photo);
              const name = photo.name ?? t('auto.photo', { index: index + 1 });
              return (
                <div className="auto-option" key={photo.id}>
                  <label>
                    <input type="checkbox" checked={order >= 0} onChange={(e) => change({ photoIds: e.currentTarget.checked
                      ? [...photoIds, photo.id]
                      : photoIds.filter((id) => id !== photo.id),
                    })} />
                    <img src={photo.src} alt="" loading="lazy" />
                    <span title={name}>{name}</span>
                  </label>
                  {order >= 0 && <span>{order + 1}</span>}
                  {order > 0 && <button aria-label={t('auto.earlier', { name })} onClick={() => movePhoto(order, order - 1)}>↑</button>}
                  {order >= 0 && order < selected.length - 1 && (
                    <button aria-label={t('auto.later', { name })} onClick={() => movePhoto(order, order + 1)}>↓</button>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>
        {mode === 'template' ? (
          <fieldset>
            <legend>{t('auto.templates')}</legend>
            <div className="auto-layout-list">
              {templates.map((template, index) => (
                <label key={`${index}:${template.name}`} className="auto-option">
                  <input type="checkbox" checked={draft.templateIndexes.has(index)} onChange={(e) => {
                    const next = new Set(draft.templateIndexes);
                    if (e.currentTarget.checked) next.add(index);
                    else next.delete(index);
                    change({ templateIndexes: next });
                  }} />
                  <span>{t('auto.template', { name: template.name, count: template.slots.length })}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <PhotoArrangementFields mode={mode} photos={selected} settings={draft.settings} aspect={layout.aspect}
            onChange={(settings) => change({ settings })} />
        )}
      </div>
      <div className="auto-layout-actions">
        <span role="status" className="auto-layout-status">
          {layout.status ? t(layout.status) : t('auto.previewCount', { count: layout.previews.length })}
        </span>
        {layout.canVary && (
          <button disabled={!layout.canApply} onClick={() => change({ variation: draft.variation + 1 })}>{t('auto.another')}</button>
        )}
        <button onClick={layout.close}>{t('common.cancel')}</button>
        <button className="primary" disabled={!layout.canApply} onClick={layout.apply}>{t('auto.apply')}</button>
      </div>
    </section>
  );
}

export function AutomaticLayoutPreviews({ layout }: Props) {
  const { t } = useT();
  if (!layout.previews.length) return null;
  return (
    <section className="album-pages" aria-label={t('auto.preview')}>
      <div className="album-page-strip auto-preview-strip">
        {layout.previews.map(({ spread, photos }, index) => {
          const label = t('auto.pagePhotos', { page: index + 1, count: photos.length });
          return (
            <button key={index} className="album-page" aria-current={index === layout.index ? 'page' : undefined}
              aria-label={label} title={photos.map(({ name }) => name).filter(Boolean).join(', ') || label}
              onClick={() => layout.setPageIndex(index)}>
              <SpreadThumbnail doc={spread.document} />
              <span>{t('pages.page', { first: index + 1 })}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
