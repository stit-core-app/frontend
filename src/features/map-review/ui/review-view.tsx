import { useState } from 'react'
import { type Finding, findingKey, type MapFindings } from '@/entities/finding'
import { addressOf, refName, type XpmMap, type XpmMapResponse } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { Accordion } from '@/shared/ui/accordion'
import { Alert } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { DescriptionList } from '@/shared/ui/description-list'
import { Icon } from '@/shared/ui/icon'
import { Skeleton } from '@/shared/ui/skeleton'
import type { AnswerResult } from '../api/findings'
import { TONE, zoneLabel } from '../lib/review'
import { answeredWhen } from '../lib/when'
import { FindingAnswer } from './finding-answer'

// Находки — своим запросом: их загрузка и сбой не держат правки и зоны.
export interface FindingsSource {
  data: MapFindings | undefined
  isError: boolean
  refetch: () => unknown
}

interface MapReviewProps {
  data: XpmMapResponse
  findings: FindingsSource
  onAnswer: (finding: Finding, state: Finding['state'], why: string) => Promise<AnswerResult>
  // Архив и папка только для чтения: ответа на находку нет.
  readOnly?: boolean
  // Панель элемента или разбор зоны — адрес «вид-id».
  onOpenElement: (address: string) => void
  onOpenChanges: () => void
}

const ANSWER: Record<Exclude<Finding['state'], 'открыта'>, TextKey> = {
  править: 'karta.otvet-na-nakhodku.answer-fix.label',
  принята: 'karta.otvet-na-nakhodku.answer-accepted.label',
  ложная: 'karta.otvet-na-nakhodku.answer-false.label',
}

const KIND: Record<Finding['kind'], TextKey> = {
  check: 'karta.nakhodki-i-probely.kind-check.badge',
  audit: 'karta.nakhodki-i-probely.kind-audit.badge',
}

const WARN =
  'M12 9v4M10.36 3.59l-8.1 13.53a1.91 1.91 0 0 0 1.63 2.88h16.22a1.91 1.91 0 0 0 1.63 -2.87l-8.1 -13.54a1.91 1.91 0 0 0 -3.28 0zM12 16h.01'

const SEVERITY_ICON: Record<Finding['severity'], string> = {
  ошибка: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 8v4M12 16h.01',
  предупреждение: WARN,
  подсказка: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0M12 9h.01M11 12h1v4h1',
}

const ICON = {
  changes: 'M4 20h4l10.5 -10.5a2.83 2.83 0 1 0 -4 -4l-10.5 10.5v4M13.5 6.5l4 4',
  findings: WARN,
  zones:
    'M8.56 3.69a9 9 0 0 0 -2.92 1.95M3.69 8.56a9 9 0 0 0 -.69 3.44M3.69 15.44a9 9 0 0 0 1.95 2.92M8.56 20.31a9 9 0 0 0 3.44 .69M15.44 20.31a9 9 0 0 0 2.92 -1.95M20.31 15.44a9 9 0 0 0 .69 -3.44M20.31 8.56a9 9 0 0 0 -1.95 -2.92M15.44 3.69a9 9 0 0 0 -3.44 -.69',
  back: 'M5 12l14 0M5 12l6 6M5 12l6 -6',
  go: 'M9 6l6 6l-6 6',
}

const ROW =
  'flex flex-col gap-0.5 w-full px-2 py-2 border-0 rounded-control bg-transparent text-left cursor-pointer hover:bg-control-hover active:bg-control-active'

const LINK =
  'inline-flex items-center gap-2 self-start max-w-full h-control -ml-1 px-1 border-0 rounded-control bg-transparent text-label text-primary cursor-pointer hover:bg-control-hover active:bg-control-active'

// Слово тяжести: ошибка и «к сведению» — словами кабинета, предупреждение — словом канона находки.
export function severityWord(severity: Finding['severity']): string {
  if (severity === 'ошибка') return t('app.shell.alert-error.label')
  if (severity === 'подсказка') return t('app.shell.alert-info.label')
  return 'Предупреждение'
}

// Вид «Что разобрать»: правки агента без ответа, находки проверки и аудита, серые зоны и белые пятна. Строка правки
// ведёт к «Правкам», зоны — к её разбору на карте, находки — к разбору здесь же: над ним «←» к списку.
export function MapReviewView({
  data,
  findings,
  onAnswer,
  readOnly = false,
  onOpenElement,
  onOpenChanges,
}: MapReviewProps) {
  const [detail, setDetail] = useState<string | null>(null)
  const { content, pending } = data
  const zones = content.zones ?? []
  const list = findings.data?.findings ?? []
  const shown = list.find((finding) => findingKey(finding) === detail)

  if (shown) {
    return (
      <FindingReview
        finding={shown}
        content={content}
        readOnly={readOnly}
        onBack={() => setDetail(null)}
        onOpenElement={onOpenElement}
        onAnswer={(state, why) => onAnswer(shown, state, why)}
      />
    )
  }

  if (pending.length === 0 && zones.length === 0 && findings.data && list.length === 0) {
    return (
      <div className="flex flex-col gap-2 px-4">
        <p className="m-0 text-body text-secondary">{t('karta.nakhodki-i-probely.empty.empty')}</p>
        <NotRun findings={findings.data} />
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <Accordion
        title={t('karta.nakhodki-i-probely.changes.section-title', { count: pending.length })}
        icon={<Glyph d={ICON.changes} />}
      >
        {pending.length === 0 ? (
          <Empty>{t('pravki.spisok-pravok.empty-first-run.empty')}</Empty>
        ) : (
          <ul className="flex flex-col m-0 p-0 list-none">
            {pending.map((change) => (
              <li key={change.n}>
                <button type="button" onClick={onOpenChanges} className={ROW}>
                  <span className="flex items-baseline gap-2 min-w-0">
                    <span className="flex-1 min-w-0 truncate text-label text-primary">
                      {t('pravki.pravki-agenta.details.section-title', { n: change.n })}
                    </span>
                    <span className="flex-none text-caption text-secondary">{change.state}</span>
                  </span>
                  {change.refs.length > 0 && (
                    <span className="text-body text-primary line-clamp-2 [overflow-wrap:anywhere]">
                      {change.refs.map((ref) => refName(content, ref)).join(', ')}
                    </span>
                  )}
                  <span className="text-caption text-secondary">
                    {change.at === '' ? change.by : `${change.by}, ${answeredWhen(change.at)}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Accordion>
      <Accordion
        title={t('karta.nakhodki-i-probely.findings.section-title', {
          count: findings.data?.open ?? 0,
        })}
        icon={<Glyph d={ICON.findings} />}
      >
        <FindingsList
          findings={findings}
          content={content}
          onOpen={(finding) => setDetail(findingKey(finding))}
        />
      </Accordion>
      <Accordion
        title={t('karta.nakhodki-i-probely.zones.section-title', { count: zones.length })}
        icon={<Glyph d={ICON.zones} />}
      >
        {zones.length === 0 ? (
          <Empty>{t('karta.nakhodki-i-probely.zones-empty.empty')}</Empty>
        ) : (
          <ul className="flex flex-col m-0 p-0 list-none">
            {zones.map((zone) => (
              <li key={zone.id}>
                <button
                  type="button"
                  onClick={() => onOpenElement(`zone-${zone.id}`)}
                  className={ROW}
                >
                  <span className="text-label text-primary [overflow-wrap:anywhere]">
                    {zoneLabel(content, zone)}
                  </span>
                  {zone.note && (
                    <span className="text-body text-secondary line-clamp-2 [overflow-wrap:anywhere]">
                      {zone.note}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Accordion>
    </div>
  )
}

function Empty({ children }: { children: string }) {
  return <p className="m-0 text-body text-secondary">{children}</p>
}

// Чего ещё не запускали: итога проверки нет — проверку карты, прогонов по лучам нет — смысловой аудит.
function NotRun({ findings }: { findings: MapFindings }) {
  return (
    <>
      {!findings.check && (
        <p className="m-0 text-caption text-secondary">
          {t('karta.nakhodki-i-probely.not-run.caption', { kind: 'check' })}
        </p>
      )}
      {findings.audits.length === 0 && (
        <p className="m-0 text-caption text-secondary">
          {t('karta.nakhodki-i-probely.not-run.caption', { kind: 'audit' })}
        </p>
      )}
    </>
  )
}

function FindingsList({
  findings,
  content,
  onOpen,
}: {
  findings: FindingsSource
  content: XpmMap
  onOpen: (finding: Finding) => void
}) {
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
  if (findings.data.findings.length === 0) {
    return (
      <div className="flex flex-col gap-1">
        <Empty>{t('karta.nakhodki-i-probely.empty-first-run.empty')}</Empty>
        <NotRun findings={findings.data} />
      </div>
    )
  }
  return (
    <ul className="flex flex-col m-0 p-0 list-none">
      {findings.data.findings.map((finding) => (
        <li key={findingKey(finding)}>
          <button type="button" onClick={() => onOpen(finding)} className={ROW}>
            <span className="truncate text-label text-primary">
              {refName(content, finding.ref)}
            </span>
            <span className="text-body text-primary line-clamp-2 [overflow-wrap:anywhere]">
              {finding.title}
            </span>
            <FindingMeta finding={finding} />
          </button>
        </li>
      ))}
    </ul>
  )
}

// Тяжесть — значком и словом, рядом род находки и ответ, если он есть: цвет здесь ничего не значит.
function FindingMeta({ finding }: { finding: Finding }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-secondary">
      <span className="inline-flex items-center gap-1">
        <Glyph d={SEVERITY_ICON[finding.severity]} />
        {severityWord(finding.severity)}
      </span>
      <span>{t(KIND[finding.kind])}</span>
      {finding.state !== 'открыта' && (
        <span className="text-primary">{t(ANSWER[finding.state])}</span>
      )}
    </span>
  )
}

function FindingReview({
  finding,
  content,
  readOnly,
  onBack,
  onOpenElement,
  onAnswer,
}: {
  finding: Finding
  content: XpmMap
  readOnly: boolean
  onBack: () => void
  onOpenElement: (address: string) => void
  onAnswer: (state: Finding['state'], why: string) => Promise<AnswerResult>
}) {
  const title = t('karta.nakhodki-i-probely.title.section-title')
  const address = addressOf(finding.ref)
  const name = refName(content, finding.ref)
  const open = t('karta.nakhodki-i-probely.open-element.action')
  return (
    <div className="flex flex-col gap-4 px-4">
      <button
        type="button"
        aria-label={t('app.shell.back-to-list.aria', { name: title })}
        onClick={onBack}
        className={LINK}
      >
        <Glyph d={ICON.back} />
        {title}
      </button>
      {address === null ? (
        <p className="m-0 text-label text-primary [overflow-wrap:anywhere]">{name}</p>
      ) : (
        <button
          type="button"
          aria-label={`${open}: ${name}`}
          data-tip={open}
          onClick={() => onOpenElement(address)}
          className={LINK}
        >
          <span className="min-w-0 truncate">{name}</span>
          <Glyph d={ICON.go} />
        </button>
      )}
      <Alert tone={TONE[finding.severity]} title={severityWord(finding.severity)}>
        <span className="flex flex-wrap items-center gap-2">
          <Badge>{t(KIND[finding.kind])}</Badge>
          {finding.state !== 'открыта' && (
            <span className="text-caption text-secondary">{t(ANSWER[finding.state])}</span>
          )}
        </span>
        <p className="[overflow-wrap:anywhere]">{finding.title}</p>
        {finding.kind === 'audit' && (
          <DescriptionList
            items={[
              { label: t('karta.nakhodki-i-probely.risk.label'), value: finding.risk },
              { label: t('karta.nakhodki-i-probely.suggestion.label'), value: finding.suggestion },
              { label: t('karta.nakhodki-i-probely.evidence.label'), value: finding.evidence },
            ]}
          />
        )}
      </Alert>
      {finding.closing === 'fix' && (
        <p className="m-0 text-body text-secondary">
          {t('karta.otvet-na-nakhodku.error-not-answered.caption')}
        </p>
      )}
      {finding.closing === 'act' && (
        <p className="m-0 text-body text-secondary">
          {t('karta.otvet-na-nakhodku.act-only.caption')}
        </p>
      )}
      {finding.closing === 'answer' && !readOnly && (
        <FindingAnswer key={findingKey(finding)} finding={finding} onAnswer={onAnswer} />
      )}
    </div>
  )
}

function Glyph({ d }: { d: string }) {
  return (
    <Icon size="sm">
      <path d={d} />
    </Icon>
  )
}
