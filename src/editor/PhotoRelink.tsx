import { useRef, useState } from 'react';
import type { Layer } from '@/data/types';
import { useT } from '@/i18n';
import { releaseProjectPhoto } from '@/lib/projectPhotos';
import { useEditorStore } from '@/state/editorStore';
import { fileToImageInfo } from './imageUtils';

interface Props {
  layer: Layer;
}

export function PhotoRelink({ layer }: Props) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const relinkPhoto = useEditorStore((state) => state.relinkPhoto);

  const relink = async (file: File) => {
    setBusy(true);
    let registeredSrc: string | undefined;
    try {
      const photo = await fileToImageInfo(file);
      registeredSrc = photo.src;
      relinkPhoto(layer.id, layer.imageSrc, photo);
    } catch (error) {
      if (registeredSrc) releaseProjectPhoto(registeredSrc);
      alert(t('project.relinkFailed', { msg: String(error) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="photo-relink">
      <p className="hint" role="status">{t('project.missingPhoto')}</p>
      <button onClick={() => input.current?.click()} disabled={busy}>{t('project.relinkPhoto')}</button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void relink(file);
        }}
      />
    </div>
  );
}
