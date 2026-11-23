import { useRef, useState } from 'react';
import { documentProjectCodec } from '@/data/project';
import { useT } from '@/i18n';
import { saveBytes } from '@/platform';
import { decodeProjectFile, encodeProjectFile, PROJECT_FILE_NAME, PROJECT_FILE_TYPES } from '@/platform/projectFile';
import { loadEditorProject, useEditorStore } from '@/state/editorStore';

export function ProjectControls() {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const saveProject = async () => {
    setBusy(true);
    try {
      const bytes = await encodeProjectFile(useEditorStore.getState(), documentProjectCodec);
      await saveBytes(PROJECT_FILE_NAME, bytes, 'application/zip');
    } catch (error) {
      alert(t('project.saveFailed', { msg: String(error) }));
    } finally {
      setBusy(false);
    }
  };

  const openProject = async (file: File) => {
    setBusy(true);
    try {
      loadEditorProject(await decodeProjectFile(file, documentProjectCodec));
    } catch (error) {
      alert(t('alert.invalidDocument', { msg: String(error) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button onClick={saveProject} disabled={busy}>{t('toolbar.saveDoc')}</button>
      <button onClick={() => input.current?.click()} disabled={busy}>{t('toolbar.open')}</button>
      <input
        ref={input}
        type="file"
        accept={PROJECT_FILE_TYPES}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void openProject(file);
        }}
      />
    </>
  );
}
