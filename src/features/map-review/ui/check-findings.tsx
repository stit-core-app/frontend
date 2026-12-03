import { useId } from 'react'
import { type Finding, findingKey } from '@/entities/finding'
import { refName, type XpmMap } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { TONE } from '../lib/review'
import { type FindingsSource, severityWord } from './review-view'

// Проверку закрывает правка карты и новый прогон: ответ «так задумано» или «ложная» находку тоже снимает.
const pending = (finding: Finding) => finding.kind === 'check' && finding.state === 'открыта'

// Раздел «Проверка карты» на листе версии: находки проверки слоя, которые ещё ждут. Ошибок нет — так и сказано,
// а предупреждения и сведения версии не мешают и стоят списком ниже.
export function CheckFindings({
  findings,
  content,
}: {
  findings: FindingsSource
  content: XpmMap
}) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 max-w-text-max">
      <h2 id={titleId} className="m-0 text-title">
        {t('karta.versiya-karty.checks.section-title')}
      </h2>
      <CheckBody findings={findings} content={content} />
    </section>
  )
}

function CheckBody({ findings, content }: { findings: FindingsSource; content: XpmMap }) {
  if (!findings.data && findings.isError) {
    return (
      <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
        <p>{t('karta.nakhodki-i-probely.error-load.inline-message')}</p>
        <div>
          <Button variant="tertiary" onClick={() => void findings.refetch()}>
            {t('karta.nakhodki-i-probely.retry.action')}
          </Button>
        </div>
      </Alert>
    )
  }
  if (!findings.data) {
    return <Skeleton label={t('karta.nakhodki-i-probely.loading-initial.status')} lines={2} />
  }
  if (!findings.data.check) {
    return (
      <p className="m-0 text-secondary">
        {t('karta.nakhodki-i-probely.not-run.caption', { kind: 'check' })}
      </p>
    )
  }
  const left = findings.data.findings.filter(pending)
  return (
    <>
      {!left.some((finding) => finding.severity === 'ошибка') && (
        <p className="m-0 text-secondary">{t('karta.versiya-karty.checks-passed.body')}</p>
      )}
      {left.length > 0 && (
        <ul className="flex flex-col gap-2 m-0 p-0 list-none">
          {left.map((finding) => (
            <li key={findingKey(finding)}>
              <Alert tone={TONE[finding.severity]} title={severityWord(finding.severity)}>
                <p>{finding.title}</p>
                <p className="text-caption text-secondary">{refName(content, finding.ref)}</p>
              </Alert>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
