import { z } from 'zod'

// Кусок текста статьи: простой текст или выделенное слово.
const RunSchema = z.union([z.string(), z.object({ strong: z.string() })])
export type Run = z.infer<typeof RunSchema>

const MarkSchema = z.enum(['exists', 'building', 'candidate'])
export type UnderMarkKind = z.infer<typeof MarkSchema>

// Блок под точкой на рисунке — разделами холста: каналы, вход, действия, барьеры со средствами снятия, средства и
// выход. Номер точки — серым после имени, как на доске.
const UnderSchema = z.object({
  point: z.string(),
  number: z.number().int(),
  channels: z.array(z.string()),
  in: z.array(z.string()),
  actions: z.array(z.string()),
  barriers: z.array(
    z.object({
      text: z.string(),
      remedies: z.array(z.object({ text: z.string(), mark: MarkSchema })),
    }),
  ),
  means: z.array(z.object({ channel: z.string().optional(), text: z.string(), mark: MarkSchema })),
  out: z.array(z.string()),
})
export type UnderPoint = z.infer<typeof UnderSchema>

export const FIGURES = ['lanes', 'points', 'under', 'lines', 'legend'] as const
export type FigureId = (typeof FIGURES)[number]

// Блок статьи. У пункта с выделенным началом (`lead`) это начало — раздел статьи в «В этой статье».
const BlockSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('item'),
    id: z.string(),
    lead: z.string().optional(),
    text: z.array(RunSchema),
  }),
  z.object({ kind: z.literal('paragraph'), id: z.string(), text: z.array(RunSchema) }),
  z.object({
    kind: z.literal('figure'),
    id: z.string(),
    figure: z.enum(FIGURES),
    under: UnderSchema.optional(),
  }),
])
export type ArticleBlock = z.infer<typeof BlockSchema>

const ArticleSchema = z.object({
  id: z.string(),
  title: z.string(),
  minutes: z.number().int().positive().optional(),
  body: z.array(BlockSchema).optional(),
})
export type Article = z.infer<typeof ArticleSchema>

export const SECTIONS = ['start', 'method', 'meeting', 'agent', 'glossary'] as const
export type SectionId = (typeof SECTIONS)[number]

export const GuideSchema = z.object({
  sections: z.array(z.object({ id: z.enum(SECTIONS), articles: z.array(ArticleSchema) })),
})
export type Guide = z.infer<typeof GuideSchema>

export interface Lesson extends Article {
  section: SectionId
}

// Тестовая карта — карта, построенная по методу: «Как работать со stit-core» встроенного проекта «stit-core»; она
// правится.
export const TEST_MAP = { project: 'stit-core', map: 'kak-rabotat' } as const

// Статьи с текстом: у остальных текста автора ещё нет, и в оглавление они не идут; раздел без статей — тоже.
export function withText(guide: Guide): Guide {
  return {
    sections: guide.sections
      .map((section) => ({
        ...section,
        articles: section.articles.filter(({ body }) => body !== undefined),
      }))
      .filter(({ articles }) => articles.length > 0),
  }
}

// Статьи подряд, в порядке оглавления: «Дальше» ведёт к следующей.
export function lessonsOf(guide: Guide): Lesson[] {
  return guide.sections.flatMap(({ id, articles }) =>
    articles.map((article) => ({ ...article, section: id })),
  )
}

// Разделы статьи для «В этой статье» — выделенные начала пунктов.
export function partsOf(article: Article): { id: string; title: string }[] {
  return (article.body ?? []).flatMap((block) =>
    block.kind === 'item' && block.lead !== undefined ? [{ id: block.id, title: block.lead }] : [],
  )
}

// «Начать за …» — сумма времени чтения статей раздела, а не обещание строкой.
export function minutesOf(articles: readonly Article[]): number {
  return articles.reduce((sum, { minutes }) => sum + (minutes ?? 0), 0)
}
