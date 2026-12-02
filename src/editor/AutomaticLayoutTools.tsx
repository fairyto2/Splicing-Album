import { useCallback, useId, useRef, useState } from 'react';
import { useT } from '@/i18n';
import { AutoLayoutBackground } from './AutoLayoutBackground';
import { PhotoArrangementFields, PolygonSettings, type ArrangementSettings } from './PhotoArrangementFields';
import { SpreadThumbnail } from './SpreadThumbnail';
import { layoutModes, type useAutomaticLayout } from './useAutomaticLayout';

interface Props {
  layout: ReturnType<typeof useAutomaticLayout>;
}

export function AutomaticLayoutTools({ layout, isMobile }: Props & { isMobile: boolean }) {
  const { t } = useT();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsId = useId();
  const optionsButton = useRef<HTMLButtonElement>(null);
  const focusOptions = useCallback((element: HTMLDivElement | null) => element?.focus({ preventScroll: true }), []);
  const { draft, templates, selected, change } = layout;
  if (!draft) return null;

  const { mode } = draft;
  const maximum = draft.limits[mode];
  const updateSettings = (settings: ArrangementSettings) => change({ settings });
  const status = layout.status
    ? t(isMobile && layout.status === 'auto.dropPhotos' ? 'auto.tapPhotos' : layout.status)
    : t('auto.previewCount', { count: layout.previews.length });
  const photoIds = selected.map(({ id }) => id);
  const movePhoto = (index: number, target: number) => {
    const next = [...photoIds];
    [next[index], next[target]] = [next[target], next[index]];
    change({ photoIds: next });
  };

  return (
    <section id="automatic-layout" className="automatic-layout" aria-label={t('auto.title')}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOptionsOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !optionsOpen) return;
        setOptionsOpen(false);
        optionsButton.current?.focus({ preventScroll: true });
      }}>
      <div className="auto-layout-controls">
        <select value={mode} aria-label={t('auto.mode')} onChange={(e) => {
          change({ mode: e.currentTarget.value as typeof mode });
          setOptionsOpen(false);
        }}>
          {layoutModes.map((choice) => <option key={choice} value={choice}>{t(`auto.${choice}Mode`)}</option>)}
        </select>
        {mode === 'polygon' && <PolygonSettings settings={draft.settings} aspect={layout.aspect} onChange={updateSettings}
          onOpen={() => setOptionsOpen(false)} />}
        {mode !== 'template' && (
          <label className="auto-inline-field" title={t('auto.gap')}>
            {t('auto.gapShort')}
            <input type="number" min={0} step="any" aria-label={t('auto.gap')}
              value={Number.isFinite(draft.settings.gapMM) ? draft.settings.gapMM : ''}
              onChange={(e) => updateSettings({ ...draft.settings, gapMM: e.currentTarget.valueAsNumber })} />
          </label>
        )}
        <AutoLayoutBackground options={layout.backdrop} />
        <button type="button" ref={optionsButton} aria-expanded={optionsOpen} aria-controls={optionsId}
          onClick={() => setOptionsOpen((open) => !open)}>{t('auto.arrangementSettings')}</button>
        <span role="status" className="auto-layout-status">{status}</span>
      </div>
      <div className="auto-layout-actions">
        <button onClick={layout.close} aria-label={t('common.cancel')} title={t('common.cancel')}>×</button>
        <button className="primary" disabled={!layout.canApply} onClick={layout.apply}>{t('auto.apply')}</button>
      </div>
      {optionsOpen && (
        <div id={optionsId} ref={focusOptions} className="auto-layout-popover" tabIndex={-1}
          role="group" aria-label={t('auto.arrangementSettings')}>
          <label>
            {t('auto.maximum')}
            <input type="number" min={1} value={Number.isFinite(maximum) ? maximum : ''} onChange={(e) =>
              change({ limits: { ...draft.limits, [mode]: e.currentTarget.valueAsNumber } })} />
          </label>
          {selected.length > 0 && (
            <fieldset>
              <legend>{t('auto.photos')}</legend>
              <div className="auto-layout-list">
                {selected.map((photo, index) => {
                  const name = photo.name ?? t('auto.photo', { index: index + 1 });
                  return (
                    <div className="auto-option" key={photo.id}>
                      <span className="auto-photo-name" title={name}>
                        <img src={photo.src} alt="" loading="lazy" />
                        <span>{name}</span>
                      </span>
                      {index > 0 && (
                        <button aria-label={t('auto.earlier', { name })} onClick={() => movePhoto(index, index - 1)}>↑</button>
                      )}
                      {index < selected.length - 1 && (
                        <button aria-label={t('auto.later', { name })} onClick={() => movePhoto(index, index + 1)}>↓</button>
                      )}
                      <button aria-label={t('auto.removePhoto', { name })}
                        onClick={() => change({ photoIds: photoIds.filter((id) => id !== photo.id) })}>×</button>
                    </div>
                  );
                })}
              </div>
            </fieldset>
          )}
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
            <PhotoArrangementFields mode={mode} photos={selected} settings={draft.settings} onChange={updateSettings} />
          )}
          {layout.canVary && (
            <button disabled={!layout.canApply} onClick={() => change({ variation: draft.variation + 1 })}>{t('auto.another')}</button>
          )}
        </div>
      )}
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
