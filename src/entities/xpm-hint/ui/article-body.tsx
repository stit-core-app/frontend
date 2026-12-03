import type { ReactNode } from 'react'
import { type TextKey, t } from '@/shared/i18n'
import { cn } from '@/shared/lib'
import type { ArticleBlock, Run, UnderMarkKind, UnderPoint } from '../model/guide'
import { LanesFigure, LEGEND_SIGNS, LinesFigure, PointsFigure, UnderMark } from './figures'

// Рисунок примера: имя для экранного чтеца и подпись — из реестра.
const IMAGES = {
  lanes: {
    Draw: LanesFigure,
    label: 'obuchenie.obuchenie-metodu.figure-lanes.aria',
    caption: 'obuchenie.obuchenie-metodu.figure-lanes.caption',
  },
  points: {
    Draw: PointsFigure,
    label: 'obuchenie.obuchenie-metodu.figure-points.aria',
    caption: 'obuchenie.obuchenie-metodu.figure-points.caption',
  },
  lines: {
    Draw: LinesFigure,
    label: 'obuchenie.obuchenie-metodu.figure-lines.aria',
    caption: 'obuchenie.obuchenie-metodu.figure-lines.caption',
  },
} as const satisfies Record<
  string,
  { Draw: (props: { label: string }) => ReactNode; label: TextKey; caption: TextKey }
>

// Подписи легенды — словами легенды холста, в порядке знаков рисунка.
const LEGEND: readonly TextKey[] = [
  'karta.karta-processa.sign-point.label',
  'karta.karta-processa.line-flow-solid.label',
  'karta.karta-processa.sign-point-outside.label',
  'karta.karta-processa.line-flow-dashed.label',
  'karta.karta-processa.sign-point-optional.label',
  'karta.karta-processa.line-interaction-sync.label',
  'karta.karta-processa.sign-trigger.label',
  'karta.karta-processa.sign-event.label',
]

const MARK: Record<UnderMarkKind, TextKey> = {
  exists: 'karta.blok-pod-tochkoj.mark-exists.label',
  building: 'karta.blok-pod-tochkoj.mark-building.label',
  candidate: 'karta.blok-pod-tochkoj.mark-candidate.label',
}

// Выделенное слово встречается в пункте один раз — оно же ключ.
function Text({ runs }: { runs: readonly Run[] }) {
  return runs.map((run) =>
    typeof run === 'string' ? run : <strong key={run.strong}>{run.strong}</strong>,
  )
}

// Пометка средства — как на холсте: «есть» — плашкой, остальное — словом.
function Mark({ kind }: { kind: UnderMarkKind }) {
  return (
    <span
      className={cn(
        'lowercase font-semibold',
        kind === 'exists'
          ? 'px-0.75 border border-(--map-ink) rounded-tag bg-(--map-ink) text-(--map-paper)'
          : 'text-(--map-note)',
      )}
    >
      {t(MARK[kind])}
    </span>
  )
}

function Part({ label, children }: { label: TextKey; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.75">
      <span className="font-semibold text-(--map-note)">{t(label)}</span>
      {children}
    </div>
  )
}

// Блок под точкой — текстом, как на холсте: имени для чтеца ему не нужно.
function UnderBlock({ point }: { point: UnderPoint }) {
  return (
    <div className="overflow-hidden border border-(--map-rule) rounded-control bg-(--map-lane-2) text-(--map-ink) text-caption">
      <UnderMark />
      <div className="flex flex-col -mt-1.5 pr-4 pb-4 pl-16">
        <span className="text-body font-bold">
          {point.point}
          <span className="font-normal text-(--map-note)">, {point.number}</span>
        </span>
        <div className="flex flex-col gap-3 mt-1.5">
          <Part label="karta.blok-pod-tochkoj.channels.label">
            {point.channels.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </Part>
          <Part label="karta.blok-pod-tochkoj.in.label">
            {point.in.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </Part>
          <Part label="karta.blok-pod-tochkoj.actions.label">
            {point.actions.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </Part>
          <Part label="karta.blok-pod-tochkoj.barriers.label">
            {point.barriers.map((barrier) => (
              <div key={barrier.text} className="flex flex-col gap-0.75">
                <span className="relative pl-3 text-(--map-barrier-text)">
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 size-1.5 bg-(--map-barrier-mark)"
                  />
                  {barrier.text}
                </span>
                {barrier.remedies.map((remedy) => (
                  <span key={remedy.text} className="flex gap-1 pl-3">
                    <span aria-hidden="true">→</span>
                    <span>
                      {remedy.text} <Mark kind={remedy.mark} />
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </Part>
          <Part label="karta.blok-pod-tochkoj.means.label">
            {point.means.map((mean) => (
              <span key={mean.text}>
                {mean.channel !== undefined && (
                  <span className="text-(--map-note)">{mean.channel}: </span>
                )}
                {mean.text} <Mark kind={mean.mark} />
              </span>
            ))}
          </Part>
          <Part label="karta.blok-pod-tochkoj.out.label">
            {point.out.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </Part>
        </div>
      </div>
    </div>
  )
}

function Figure({ block }: { block: Extract<ArticleBlock, { kind: 'figure' }> }) {
  if (block.figure === 'legend') {
    // Легенда — текст: знак и слово рядом, имени для чтеца ей не нужно.
    return (
      <figure className="flex flex-col gap-2 m-0">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-2 m-0 p-4 list-none border border-(--map-rule) rounded-control bg-(--map-paper) text-(--map-ink) text-body">
          {LEGEND.map((label, index) => (
            <li key={label} className="flex items-center gap-3">
              {LEGEND_SIGNS[index]}
              {t(label)}
            </li>
          ))}
        </ul>
        <figcaption className="text-caption text-secondary">
          {t('obuchenie.obuchenie-metodu.figure-legend.caption')}
        </figcaption>
      </figure>
    )
  }
  if (block.figure === 'under') {
    return (
      <figure className="flex flex-col gap-2 m-0">
        {block.under && <UnderBlock point={block.under} />}
        <figcaption className="text-caption text-secondary">
          {t('obuchenie.obuchenie-metodu.figure-under.caption')}
        </figcaption>
      </figure>
    )
  }
  const { Draw, label, caption } = IMAGES[block.figure]
  return (
    <figure className="flex flex-col gap-2 m-0">
      <div className="overflow-hidden border border-(--map-rule) rounded-control bg-(--map-paper)">
        <Draw label={t(label)} />
      </div>
      <figcaption className="text-caption text-secondary">{t(caption)}</figcaption>
    </figure>
  )
}

interface ArticleBodyProps {
  blocks: readonly ArticleBlock[]
  // Адрес пункта на листе: к нему ведёт «В этой статье».
  anchor: (id: string) => string
}

// Текст статьи — колонка чтения 16/26: пункты списком, рисунки примера во всю колонку, подпись серым под рисунком.
export function ArticleBody({ blocks, anchor }: ArticleBodyProps) {
  return (
    <div className="flex flex-col gap-4">
      {blocks.map((block) => {
        if (block.kind === 'figure') return <Figure key={block.id} block={block} />
        if (block.kind === 'paragraph') {
          return (
            <p key={block.id} className="m-0 text-reading">
              <Text runs={block.text} />
            </p>
          )
        }
        return (
          <ul key={block.id} className="m-0 px-6 list-disc">
            <li
              id={anchor(block.id)}
              tabIndex={-1}
              className="text-reading scroll-mt-8 outline-none"
            >
              {block.lead !== undefined && <strong>{block.lead}</strong>}
              <Text runs={block.text} />
            </li>
          </ul>
        )
      })}
    </div>
  )
}
