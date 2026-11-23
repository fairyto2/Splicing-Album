import { useT } from '@/i18n';
import type { PrintFinding } from '@/export/preflight';

interface Props {
  findings: PrintFinding[];
  allowEmpty: boolean;
  onAllowEmptyChange(allow: boolean): void;
  onLocate(finding: PrintFinding): void;
}

export function PreflightReview({ findings, allowEmpty, onAllowEmptyChange, onLocate }: Props) {
  const { t } = useT();
  return (
    <section className="print-preflight" aria-label={t('preflight.title')}>
      <h3>{t('preflight.title')}</h3>
      <ul>
        {findings.map((finding) => (
          <li key={`${finding.spreadId}:${finding.layerId}`}>
            <button type="button" onClick={() => onLocate(finding)}>
              {t('preflight.location', { pages: finding.pageNumbers.join(', '), name: finding.layerName })}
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
          <input type="checkbox" checked={allowEmpty} onChange={(e) => onAllowEmptyChange(e.target.checked)} />
          {t('preflight.allowEmpty')}
        </label>
      )}
    </section>
  );
}
