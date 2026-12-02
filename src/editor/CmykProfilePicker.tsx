import { useId } from 'react';
import { useT } from '@/i18n';
import { CmykProfileError, readCmykProfile, type CmykProfile } from '@/export/lcms';
import { binaryFilePickerAccept } from '@/platform';

export type CmykProfileSelection =
  | { status: 'matrix' }
  | { status: 'loading'; fileName: string }
  | { status: 'ready'; profile: CmykProfile }
  | { status: 'error'; fileName: string; problem: CmykProfileError['problem'] | 'read' };

interface Props {
  selection: CmykProfileSelection;
  onChange: (selection: CmykProfileSelection) => void;
  disabled?: boolean;
  required?: boolean;
}

export function CmykProfilePicker({ selection, onChange, disabled, required }: Props) {
  const { t } = useT();
  const statusId = useId();

  const chooseProfile = async (file: File) => {
    onChange({ status: 'loading', fileName: file.name });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const profile = await readCmykProfile(bytes, file.name);
      onChange({ status: 'ready', profile });
    } catch (error) {
      const problem = error instanceof CmykProfileError ? error.problem : 'read';
      onChange({ status: 'error', fileName: file.name, problem });
    }
  };

  return (
    <div className="icc-profile">
      <label>
        {t('export.iccProfile')}
        <input
          type="file"
          accept={binaryFilePickerAccept('.icc,.icm,application/vnd.iccprofile')}
          aria-describedby={statusId}
          aria-required={required}
          disabled={disabled || selection.status === 'loading'}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void chooseProfile(file);
          }}
        />
      </label>
      <p id={statusId} role={selection.status === 'error' ? 'alert' : 'status'}>
        {selection.status === 'matrix' && t(required ? 'export.iccRequired' : 'export.iccMatrix')}
        {selection.status === 'loading' && t('export.iccLoading', { name: selection.fileName })}
        {selection.status === 'ready' && t('export.iccActive', { name: selection.profile.name })}
        {selection.status === 'error' && t(`export.iccError.${selection.problem}`, { name: selection.fileName })}
      </p>
      {(selection.status === 'ready' || selection.status === 'error') && (
        <button type="button" disabled={disabled} onClick={() => onChange({ status: 'matrix' })}>
          {t(required ? 'export.iccRemove' : 'export.iccClear')}
        </button>
      )}
    </div>
  );
}
