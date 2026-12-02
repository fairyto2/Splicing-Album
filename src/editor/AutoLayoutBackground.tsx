import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_BACKGROUND_BLUR_MM, type PageBackground } from '@/data/types';
import { useT } from '@/i18n';
import { releaseProjectPhoto } from '@/lib/projectPhotos';
import { fileToImageInfo } from './imageUtils';

type BackgroundMode = 'white' | PageBackground['kind'];
const defaultBlurMM = 5;

export function useAutoLayoutBackground() {
  const [mode, setMode] = useState<BackgroundMode>('white');
  const [photo, setPhoto] = useState<{ src: string; name: string }>();
  const [blurMM, setBlurMM] = useState(defaultBlurMM);
  const [busy, setBusy] = useState(false);
  const [invalidFile, setInvalidFile] = useState(false);
  const draftSource = useRef<string | undefined>(undefined);
  const uploadVersion = useRef(0);

  const discardDraftPhoto = useCallback(() => {
    uploadVersion.current++;
    if (draftSource.current) releaseProjectPhoto(draftSource.current);
    draftSource.current = undefined;
  }, []);
  useEffect(() => discardDraftPhoto, [discardDraftPhoto]);

  const upload = async (file: File) => {
    const version = ++uploadVersion.current;
    setBusy(true);
    setInvalidFile(false);
    try {
      const next = await fileToImageInfo(file);
      if (version !== uploadVersion.current) {
        releaseProjectPhoto(next.src);
        return;
      }
      if (draftSource.current) releaseProjectPhoto(draftSource.current);
      draftSource.current = next.src;
      setPhoto(next);
    } catch {
      if (version === uploadVersion.current) setInvalidFile(true);
    } finally {
      if (version === uploadVersion.current) setBusy(false);
    }
  };

  const background = useMemo<PageBackground | undefined>(() => {
    if (mode === 'transparent') return { kind: 'transparent' };
    if (mode === 'photo-fill') return { kind: 'photo-fill', blurMM };
    if (mode === 'image' && photo) return { kind: 'image', imageSrc: photo.src, name: photo.name, blurMM: 0 };
  }, [mode, photo, blurMM]);

  return {
    mode, photo, blurMM, busy, invalidFile, upload, background,
    ready: !busy && (mode !== 'image' || Boolean(photo)),
    chooseMode(next: BackgroundMode) {
      setMode(next);
      setInvalidFile(false);
    },
    changeBlur: setBlurMM,
    keepPhoto() {
      if (background?.kind === 'image') draftSource.current = undefined;
    },
    reset() {
      discardDraftPhoto();
      setMode('white');
      setPhoto(undefined);
      setBlurMM(defaultBlurMM);
      setBusy(false);
      setInvalidFile(false);
    },
  };
}

export function AutoLayoutBackground({ options }: { options: ReturnType<typeof useAutoLayoutBackground> }) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  return (
    <fieldset className="auto-background">
      <legend>{t('background.title')}</legend>
      <div className="auto-background-fields">
        <label>
          {t('background.mode')}
          <select value={options.mode} onChange={(event) => options.chooseMode(event.currentTarget.value as BackgroundMode)}>
            <option value="white">{t('background.white')}</option>
            <option value="transparent">{t('background.transparent')}</option>
            <option value="image">{t('background.image')}</option>
            <option value="photo-fill">{t('background.photoFill')}</option>
          </select>
        </label>
        {options.mode === 'image' && (
          <div className="auto-background-file">
            <button type="button" disabled={options.busy} onClick={() => input.current?.click()}>
              {t(options.photo ? 'background.replace' : 'background.add')}
            </button>
            <input ref={input} type="file" accept="image/*" hidden disabled={options.busy} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void options.upload(file);
            }} />
            {options.photo && <span title={options.photo.name}>{options.photo.name}</span>}
            {options.busy && <span role="status">{t('background.reading')}</span>}
          </div>
        )}
        {options.mode === 'photo-fill' && (
          <label>
            {t('background.blur')} <output>{options.blurMM} mm</output>
            <input type="range" min={0} max={MAX_BACKGROUND_BLUR_MM} step={0.5}
              aria-label={t('background.blur')}
              value={options.blurMM} onChange={(event) => options.changeBlur(event.currentTarget.valueAsNumber)} />
          </label>
        )}
      </div>
      {options.mode === 'image' && options.invalidFile && (
        <p className="auto-layout-error" role="alert">{t('background.invalidFile')}</p>
      )}
    </fieldset>
  );
}
