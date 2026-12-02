import { useT } from '@/i18n';
import type { PrintFinding } from '@/export/preflight';

interface Props {
  findings: PrintFinding[];
  allowEmpty: boolean;
  disabled?: boolean;
  onAllowEmptyChange(allow: boolean): void;
  onLocate(finding: PrintFinding): void;
}

export function PreflightReview({ findings, allowEmpty, disabled, onAllowEmptyChange, onLocate }: Props) {
  const { t } = useT();
  return (
    <section className="print-preflight" aria-label={t('preflight.title')}>
      <h3>{t('preflight.title')}</h3>
      <ul>
        {findings.map((finding) => (
          <li key={`${finding.spreadId}:${finding.layerId}`}>
            <button type="button" disabled={disabled} onClick={() => onLocate(finding)}>
              {t('preflight.location', {
                pages: finding.pageNumbers.join(', '),
                name: finding.layerId === undefined && !finding.layerName ? t('background.title') : finding.layerName,
              })}
            </button>
            <span>
              {finding.kind === 'resolution'
                ? t('preflight.resolution', { ppi: Math.round(finding.ppi * 10) / 10 })
                : t(`preflight.${finding.kind}`)}
            </span>
          </li>
        ))}
      </ul>
      {findings.some((finding) => finding.kind === 'empty') && (
        <label className="preflight-confirm">
          <input type="checkbox" checked={allowEmpty} disabled={disabled}
            onChange={(e) => onAllowEmptyChange(e.target.checked)} />
          {t('preflight.allowEmpty')}
        </label>
      )}
    </section>
  );
}
