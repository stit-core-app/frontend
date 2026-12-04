import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { MapSelection } from '../model/selection'
import type { StageMarks } from '../model/stages'
import { flow, lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'
import type { IslandMode } from './map-island'
import { StageBand } from './stage-band'

// 1 — вход по почте, 2 — сайт среди своих каналов, 3 — без каналов.
const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' })],
  stages: [{ id: 'э1', name: 'Начало', from: '1' }],
  channels: [
    { id: 'mail', name: 'Почта' },
    { id: 'site', name: 'Сайт' },
  ],
  nodes: [
    point('1', 'a', { in: [{ text: 'Письмо', channel: 'mail' }] }),
    point('2', 'a', { channels: ['site'], joint: ['Опекун'] }),
    point('3', 'a'),
  ],
  links: [flow('1', '2', { label: 'дальше' }), flow('2', '3', { label: 'потом' })],
})

// Выбор фильтра помнит вкладка: у каждого теста своя карта.
let maps = 0
beforeEach(() => {
  maps += 1
  stubTextSizes()
})

afterEach(() => vi.restoreAllMocks())

function Harness({ map, mode }: { map: XpmMap; mode?: IslandMode | undefined }) {
  const [selected, setSelected] = useState<MapSelection | null>(null)
  return (
    <MapCanvas
      name="Карта"
      slug="zapis"
      place={`clinic/${maps}`}
      map={map}
      selected={selected}
      onSelect={setSelected}
      mode={mode}
    />
  )
}

const chip = () =>
  screen.getByRole('button', { name: /^(Выделить узлы по каналам|Каналы: выбрано)/ })
const dialog = () => screen.getByRole('dialog', { name: 'Каналы карты' })

// Знаки, которые фильтр сделал бледнее, — по разметке листа.
const dimNodes = (html: string) =>
  [...html.matchAll(/class="xpm-node" data-node="([^"]+)"([^>]*)>/g)]
    .filter(([, , rest]) => rest?.includes('data-flt="dim"'))
    .map(([, id]) => id)
const dimText = (text: string) =>
  screen.queryByText(text, { selector: '.xpm-text[data-flt="dim"] span' }) !== null
const litLines = (html: string) =>
  (/class="xpm-flt-lines"[^>]*>(.*?)<\/svg>/.exec(html)?.[1] ?? '').split('<g>').length - 1

async function pick(channel: string, dir?: string) {
  const user = userEvent.setup()
  if (!screen.queryByRole('dialog')) await user.click(chip())
  await user.click(within(dialog()).getByRole('button', { name: channel }))
  if (dir) await user.click(within(dialog()).getByRole('button', { name: dir }))
}

describe('фильтр по каналам на холсте', () => {
  it('плашка «Каналы» — над окном карты, когда у узлов два канала', async () => {
    const { container } = render(<Harness map={MAP} />)

    expect(chip()).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Карта' })).queryByRole('button', {
        name: /Каналы/,
      }),
    ).not.toBeInTheDocument()
    expect(container.innerHTML).not.toContain('data-flt')
    await expectNoA11yViolations(container)
  })

  it('у карты с одним каналом плашки нет', () => {
    render(<Harness map={{ ...MAP, nodes: MAP.nodes.filter(({ id }) => id !== '1') }} />)

    expect(
      screen.queryByRole('button', { name: 'Выделить узлы по каналам' }),
    ).not.toBeInTheDocument()
  })

  it('выбор: не подошедшее бледнее — знак, отметка, подписи линий; линии с ярким концом — поверх', async () => {
    const { container } = render(<Harness map={MAP} />)

    await pick('Почта', 'Почта — на вход')

    const { innerHTML: html } = container
    expect(html).toContain('class="xpm-map" data-flt="quiet"')
    expect(dimNodes(html)).toEqual(['2', '3'])
    expect([dimText('дальше'), dimText('потом'), dimText('+ Опекун')]).toEqual([false, true, true])
    expect(
      screen.getByText('Начало', { selector: '.xpm-text:not([data-flt]) span' }),
    ).toBeInTheDocument()
    // Ярко — линия 1 → 2: её конец — узел 1.
    expect(litLines(html)).toBe(1)
  })

  it('у подошедшего горит плашка выбранного канала, у остальных — нет', async () => {
    const { container } = render(<Harness map={MAP} />)

    await pick('Сайт')

    expect(screen.getByText('Сайт', { selector: '.xpm-chip[data-flt="lit"]' })).toBeInTheDocument()
    expect(dimNodes(container.innerHTML)).toEqual(['1', '3'])
    expect(dimText('+ Опекун')).toBe(false)
  })

  it('выбранный знак — ярко, даже если не подошёл', async () => {
    const { container } = render(<Harness map={MAP} />)
    await pick('Почта', 'Почта — на вход')
    fireEvent.keyDown(dialog(), { key: 'Escape' })

    fireEvent.click(screen.getByRole('button', { name: /Точка 3/ }))

    expect(dimNodes(container.innerHTML)).toEqual(['2'])
  })

  it('в режиме правки фильтр не действует: нужны все знаки', async () => {
    const { container, rerender } = render(<Harness map={MAP} />)
    await pick('Почта', 'Почта — на вход')

    rerender(<Harness map={MAP} mode={{ text: 'Выберите место', onCancel: () => undefined }} />)

    expect(container.innerHTML).not.toContain('data-flt')
    expect(chip()).toHaveAccessibleName('Каналы: выбрано 1, узлов с ними: 1 из 3')
  })
})

describe('полоса этапов и плашка фильтра', () => {
  // Карта в окне начинается на 1600 × 1000 px его содержимого: этап a — 1640…1900, этап b — 1900…2440 px.
  const MARKS: StageMarks = {
    list: [
      { id: 'a', name: 'Обращение', x: 40, label: [40, 14, 260, 58] },
      { id: 'b', name: 'Запись', x: 300, label: [300, 14, 520, 58] },
    ],
    first: 40,
    width: 800,
    height: 400,
  }

  const fits = (taken?: number) => {
    // Имя — по 10 px на букву.
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
      return (this.getAttribute('data-name')?.length ?? 0) * 10
    })
    const frame = document.createElement('section')
    for (const [key, value] of [
      ['scrollLeft', 1560],
      ['scrollTop', 1100],
      ['clientWidth', 900],
      ['clientHeight', 600],
    ] as const) {
      Object.defineProperty(frame, key, { configurable: true, value })
    }
    const { container, unmount } = render(
      <StageBand
        marks={MARKS}
        zoom={1}
        frame={{ current: frame }}
        sheet={{ current: document.createElement('div') }}
        cover={0}
        width={800}
        height={480}
        taken={taken}
      />,
    )
    const { innerHTML: html } = container
    unmount()
    return (html.match(/class="xpm-stage-cut"[^>]*/g) ?? []).map((cut) =>
      cut.includes('data-fit="true"'),
    )
  }

  it('имя этапа под плашку не встаёт: справа видимой части — её место', () => {
    expect(fits()).toEqual([true, true])
    // Видно 1560…2460 px, плашка с зазорами — правые 500: у «Записи» остаётся 44 px из 60.
    expect(fits(500)).toEqual([true, false])
  })
})
