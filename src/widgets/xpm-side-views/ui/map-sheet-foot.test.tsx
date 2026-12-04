import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations, renderWithProviders } from '@/shared/lib/testing'
import type { SideView } from '../config/views'
import { footColumns, legendWidth } from '../lib/foot'
import type { LegendChannel } from './map-legend'
import { type FootView, MapSheetFoot, tableRows } from './map-sheet-foot'

const MAP: XpmMap = {
  xpm: 4,
  map: {
    name: 'Запись к врачу',
    modality: 'как есть',
    status: 'draft',
    system: 'Запись и приём пациентов',
    purpose: 'Увидеть, где сеть теряет пациентов',
    boundary: { start: 'Появились симптомы', end: 'Заключение на руках' },
  },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  nodes: [
    { id: '1', type: 'point', lane: 'p', name: 'Выбор врача' },
    { id: 'С1', type: 'event', lane: 'p', name: 'Запись создана', role: 'веха' },
  ],
  links: [{ from: '1', to: 'С1', type: 'ток' }],
  legend: [{ sign: '₽', meaning: 'платная услуга вне полиса' }],
}

const SITE: LegendChannel = { word: 'Сайт', icon: 'M3 12h18' }
const PHONE: LegendChannel = { word: 'Телефон', icon: 'M5 4h4l2 5' }

function Foot({
  map = MAP,
  width = 7472,
  view = null,
  channels = [SITE, PHONE],
  onOpen = () => undefined,
}: {
  map?: XpmMap
  width?: number
  view?: SideView | null
  channels?: readonly LegendChannel[]
  onOpen?: (view: FootView, from: HTMLElement) => void
}) {
  return (
    <MapSheetFoot
      map={map}
      channels={channels}
      width={width}
      view={view}
      where={{ project: 'clinic', map: 'zapis' }}
      onOpen={onOpen}
    />
  )
}

// Табличка идёт первой: первые три строки — её поля, дальше — строки легенды.
const values = () => screen.getAllByRole('definition').map((item) => item.textContent)

describe('табличка и легенда на листе', () => {
  it('табличка: имя карты, цель, модальность словами, граница «начало → конец», ссылка на лист версии', async () => {
    const { container } = renderWithProviders(<Foot />)
    await screen.findByRole('button', { name: 'Описание карты' })

    expect(screen.getByText('Запись к врачу')).toBeVisible()
    expect(
      screen
        .getAllByRole('term')
        .slice(0, 3)
        .map((term) => term.textContent),
    ).toEqual(['Цель картирования', 'Модальность', 'Граница'])
    expect(values().slice(0, 3)).toEqual([
      'Увидеть, где сеть теряет пациентов',
      'как есть',
      'Появились симптомы → Заключение на руках',
    ])
    expect(screen.getByRole('link', { name: 'Версия карты' })).toHaveAttribute(
      'href',
      '/projects/clinic/maps/zapis/version',
    )
    await expectNoA11yViolations(container)
  })

  it('пустого поля нет: без цели и границы — только модальность; граница с одной стороны — открытой', () => {
    const passport = { ...MAP.map, purpose: undefined, boundary: undefined }
    expect(tableRows(passport)).toEqual([['karta.karta-processa.modality.label', 'как есть']])
    expect(tableRows({ ...passport, boundary: { end: 'Заключение' } })).toEqual([
      ['karta.karta-processa.modality.label', 'как есть'],
      ['karta.karta-processa.boundary.label', '→ Заключение'],
    ])
  })

  it('легенда: только знаки этой карты группами, каналы и свои знаки; клавиш нет', async () => {
    renderWithProviders(<Foot />)
    await screen.findByRole('button', { name: 'Легенда' })

    expect(screen.getByText('Легенда')).toBeVisible()
    expect(values().slice(3)).toEqual([
      'ключевая точка',
      'событие',
      'канал точки',
      'знак входа или выхода',
      'вход',
      'выход',
      'вход и выход',
      'временная плашка',
      'линия тока',
      'платная услуга вне полиса',
    ])
    expect(screen.queryByText('Клавиши')).not.toBeInTheDocument()
  })

  it('знаков нет — легенды нет, табличка остаётся', async () => {
    renderWithProviders(<Foot map={{ ...MAP, nodes: [], links: [], legend: [] }} channels={[]} />)

    expect(await screen.findByRole('button', { name: 'Описание карты' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Легенда' })).not.toBeInTheDocument()
  })

  it('ширина — не шире трети карты: широкая карта — четыре колонки, узкая — меньше, кегль тот же', async () => {
    expect(footColumns(7472)).toBe(4)
    expect(footColumns(4200)).toBe(2)
    expect(footColumns(800)).toBe(1)
    expect(legendWidth(4)).toBeCloseTo(1411.2, 0)

    const { container } = renderWithProviders(<Foot width={4200} />)
    await screen.findByRole('button', { name: 'Легенда' })
    expect(container.innerHTML).toContain('grid-template-columns: repeat(2, ')
  })

  it('колонок не больше, чем строк в самой длинной группе: два узла без каналов — две колонки', async () => {
    const { container } = renderWithProviders(
      <Foot map={{ ...MAP, links: [], legend: [] }} channels={[]} width={7472} />,
    )
    await screen.findByRole('button', { name: 'Легенда' })

    expect(container.innerHTML).toContain('grid-template-columns: repeat(2, ')
  })

  it('нажатие на табличку открывает описание, на легенду — легенду; Enter на табличке в фокусе — описание', async () => {
    const user = userEvent.setup()
    const opened: [FootView, string | null][] = []
    renderWithProviders(
      <Foot onOpen={(view, from) => opened.push([view, from.getAttribute('aria-label')])} />,
    )

    await user.click(await screen.findByRole('button', { name: 'Описание карты' }))
    await user.click(screen.getByRole('button', { name: 'Легенда' }))
    screen.getByRole('button', { name: 'Описание карты' }).focus()
    await user.keyboard('{Enter}')
    expect(opened).toEqual([
      ['summary', 'Описание карты'],
      ['legend', 'Легенда'],
      ['summary', 'Описание карты'],
    ])
  })

  it('выбрана, пока открыт её вид: табличка — при описании карты, легенда — при легенде', async () => {
    renderWithProviders(<Foot view="summary" />)
    const table = await screen.findByRole('button', { name: 'Описание карты' })

    expect(table).toHaveAttribute('aria-expanded', 'true')
    expect(table).toHaveAttribute('aria-controls', 'xpm-side-view')
    expect(screen.getByRole('button', { name: 'Легенда' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
})
