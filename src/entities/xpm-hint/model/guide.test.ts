import { type Guide, GuideSchema, lessonsOf, minutesOf, partsOf, withText } from './guide'
import content from './guide.json'

const guide: Guide = {
  sections: [
    {
      id: 'start',
      articles: [
        {
          id: 'one',
          title: 'Первая',
          minutes: 2,
          body: [
            { kind: 'item', id: 'a', lead: 'Раз', text: [' — первый.'] },
            { kind: 'item', id: 'note', text: ['Пункт без выделенного начала.'] },
            { kind: 'figure', id: 'f', figure: 'legend' },
            { kind: 'item', id: 'b', lead: 'Два', text: [' — второй.'] },
          ],
        },
        { id: 'blank', title: 'Без текста', minutes: 5 },
      ],
    },
    { id: 'meeting', articles: [{ id: 'later', title: 'Тоже без текста' }] },
    {
      id: 'glossary',
      articles: [{ id: 'terms', title: 'Понятия', minutes: 3, body: [] }],
    },
  ],
}

describe('База знаний: статьи', () => {
  it('содержание кабинета читается схемой: пять разделов, у каждой статьи — текст и время чтения', () => {
    const parsed = GuideSchema.parse(content)

    expect(parsed.sections.map(({ id, articles }) => [id, articles.map((a) => a.id)])).toEqual([
      ['start', ['minute', 'usage', 'who', 'path']],
      ['method', ['why', 'build', 'notation']],
      ['meeting', ['prepare']],
      ['agent', ['work', 'help', 'transcript']],
      ['glossary', ['terms']],
    ])
    expect(lessonsOf(withText(parsed))).toHaveLength(12)
    expect(lessonsOf(parsed).filter(({ minutes }) => minutes === undefined)).toEqual([])
  })

  it('статьи без текста и разделы без статей с текстом не показываются', () => {
    expect(
      withText(guide).sections.map(({ id, articles }) => [id, articles.map((a) => a.id)]),
    ).toEqual([
      ['start', ['one']],
      ['glossary', ['terms']],
    ])
  })

  it('статьи подряд — в порядке оглавления, с разделом', () => {
    expect(lessonsOf(withText(guide)).map(({ id, section }) => [id, section])).toEqual([
      ['one', 'start'],
      ['terms', 'glossary'],
    ])
  })

  it('разделы статьи — выделенные начала пунктов', () => {
    const [first] = lessonsOf(guide)

    expect(first && partsOf(first)).toEqual([
      { id: 'a', title: 'Раз' },
      { id: 'b', title: 'Два' },
    ])
    expect(partsOf({ id: 'x', title: 'Без текста' })).toEqual([])
  })

  it('минуты раздела — сумма времени чтения его статей', () => {
    expect(minutesOf(guide.sections[0]?.articles ?? [])).toBe(7)
    expect(minutesOf(withText(guide).sections[0]?.articles ?? [])).toBe(2)
    expect(minutesOf([{ id: 'x', title: 'Без времени' }])).toBe(0)
  })
})
