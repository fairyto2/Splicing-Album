import { selectDocument, useEditorStore } from '@/state/editorStore';
import { useT } from '@/i18n';
import type { Layer } from '@/data/types';
import { isMissingProjectPhoto } from '@/lib/projectPhotos';
import { useUnreadableImage } from '@/lib/imageCache';
import { PhotoRelink } from './PhotoRelink';

export function LayerPanel() {
  const doc = useEditorStore(selectDocument);
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const selectLayer = useEditorStore((s) => s.selectLayer);
  const removeLayer = useEditorStore((s) => s.removeLayer);
  const moveLayerZ = useEditorStore((s) => s.moveLayerZ);
  const setLayerOpacity = useEditorStore((s) => s.setLayerOpacity);
  const setLayerFit = useEditorStore((s) => s.setLayerFit);
  const fillBleed = useEditorStore((s) => s.fillBleed);
  const setLayerRotation = useEditorStore((s) => s.setLayerRotation);
  const addText = useEditorStore((s) => s.addText);
  const setLayerText = useEditorStore((s) => s.setLayerText);
  const { t } = useT();

  const layersTopFirst = [...doc.layers].sort((a, b) => b.zIndex - a.zIndex);
  const selected = doc.layers.find((l) => l.id === selectedLayerId);
  const unreadable = useUnreadableImage(selected?.imageSrc ?? '');
  const missingPhoto = selected?.imageSrc && (unreadable || isMissingProjectPhoto(selected.imageSrc));
  const layerLabel = (layer: Layer) => layer.text
    ? layer.text.value.trim() || t(`layers.textRole.${layer.text.role}`)
    : layer.name || t('layers.unnamed');

  return (
    <aside className="layers">
      <h2>{t('layers.title')}</h2>

      <div className="add-text-buttons">
        <button onClick={() => addText('title')}>{t('layers.addTitle')}</button>
        <button onClick={() => addText('caption')}>{t('layers.addCaption')}</button>
      </div>

      {layersTopFirst.length === 0 && <p className="muted">{t('layers.empty')}</p>}

      <ul className="layer-list">
        {layersTopFirst.map((layer) => (
          <li
            key={layer.id}
            className={layer.id === selectedLayerId ? 'layer-item selected' : 'layer-item'}
            onClick={() => selectLayer(layer.id)}
          >
            <span className="layer-name" title={layerLabel(layer)}>{layerLabel(layer)}</span>
            <span className="layer-actions">
              <button
                title={t('layers.bringForward')}
                onClick={(e) => {
                  e.stopPropagation();
                  moveLayerZ(layer.id, 'up');
                }}
              >
                ↑
              </button>
              <button
                title={t('layers.sendBackward')}
                onClick={(e) => {
                  e.stopPropagation();
                  moveLayerZ(layer.id, 'down');
                }}
              >
                ↓
              </button>
              <button
                title={t('common.delete')}
                onClick={(e) => {
                  e.stopPropagation();
                  removeLayer(layer.id);
                }}
              >
                ✕
              </button>
            </span>
          </li>
        ))}
      </ul>

      {selected && (
        <div className="layer-props">
          <h3>{selected.text ? t(`layers.textRole.${selected.text.role}`) : selected.name}</h3>
          {selected.text && (
            <>
              <label>
                {t('layers.textValue')}
                <textarea rows={4} value={selected.text.value}
                  onChange={(e) => setLayerText(selected.id, { value: e.target.value })} />
              </label>
              <div className="text-style-controls">
                <label>
                  {t('layers.fontSizePt')}
                  <input type="number" min={0.1} step="any" value={selected.text.fontSizePt}
                    onChange={(e) => setLayerText(selected.id, { fontSizePt: e.target.valueAsNumber })} />
                </label>
                <label>
                  {t('layers.textColor')}
                  <input type="color" value={selected.text.color}
                    onChange={(e) => setLayerText(selected.id, { color: e.target.value })} />
                </label>
              </div>
            </>
          )}
          <label>
            {t('layers.opacity')}
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={selected.opacity}
              onChange={(e) => setLayerOpacity(selected.id, Number(e.target.value))}
            />
            <span>{Math.round(selected.opacity * 100)}%</span>
          </label>
          {!selected.text && <label>
            {t('layers.fit')}
            <select
              value={selected.fit}
              onChange={(e) => setLayerFit(selected.id, e.target.value as 'cover' | 'contain')}
            >
              <option value="cover">{t('layers.fitCover')}</option>
              <option value="contain">{t('layers.fitContain')}</option>
            </select>
          </label>}
          <label>
            {t('layers.rotation')}
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              value={selected.rotation}
              onChange={(e) => setLayerRotation(selected.id, Number(e.target.value))}
            />
            <span>{Math.round(selected.rotation)}°</span>
          </label>
          <div className="rotate-buttons">
            <button title={t('layers.rotateLeft')} onClick={() => setLayerRotation(selected.id, selected.rotation - 90)}>
              ⟲ 90°
            </button>
            <button title={t('layers.resetRotation')} onClick={() => setLayerRotation(selected.id, 0)}>
              {t('layers.resetRotation')}
            </button>
            <button title={t('layers.rotateRight')} onClick={() => setLayerRotation(selected.id, selected.rotation + 90)}>
              ⟳ 90°
            </button>
          </div>
          {!selected.text && selected.imageSrc === '' && <p className="hint">{t('layers.emptySlotHint')}</p>}
          {missingPhoto && <PhotoRelink key={selected.id} layer={selected} />}
          {selected.imageSrc && !missingPhoto && (
            <button type="button" disabled={doc.frameLocked}
              title={doc.frameLocked ? t('print.unlockToFill') : undefined}
              onClick={() => fillBleed(selected.id)}>
              {t('print.fillBleed')}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
