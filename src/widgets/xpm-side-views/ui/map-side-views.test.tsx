import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import type { SideView } from '../config/views'
import type { LegendChannel } from './map-legend'
import { MapSideViews } from './map-side-views'
import { sideViewTools } from './side-view-tools'

const MAP: XpmMap = {
  xpm: 4,
  map: {
    name: 'Запись к врачу',
    modality: 'как есть',
    status: 'draft',
    system: 'Запись и приём пациентов',
    boundary: { end: 'Заключение на руках' },
    authors: ['Аналитик проекта', 'Старший администратор'],
  },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  nodes: [],
  legend: [
    { sign: '₽', meaning: 'платная услуга вне полиса' },
    { sign: 'ЛИС', meaning: 'лабораторная система партнёра' },
  ],
}

const MAIL: LegendChannel = { word: 'Почта', icon: 'M3 7l9 6l9 -6' }
const DESK: LegendChannel = { word: 'Регистратура', icon: 'M3 21h18' }

// Островок — кнопки видов, как их рисует полотно: страница отдаёт их островку.
function Screen({ map = MAP, channels }: { map?: XpmMap; channels?: LegendChannel[] }) {
  const [view, setView] = useState<SideView | null>(null)
  return (
    <SidePanelProvider>
      <main>
        <h1>Карта</h1>
        <div role="toolbar" aria-label="Инструменты карты">
          {sideViewTools(view, setView).map((tool) => (
            <button
              key={tool.key}
              type="button"
              aria-label={tool.label}
              aria-expanded={tool.expanded}
              aria-controls={tool.controls}
              onClick={tool.onClick}
            >
              <svg aria-hidden="true">{tool.icon}</svg>
            </button>
          ))}
        </div>
      </main>
      {view && (
        <MapSideViews view={view} map={map} channels={channels} onClose={() => setView(null)} />
      )}
      <SidePanelSlot />
    </SidePanelProvider>
  )
}

const tool = (name: string) =>
  within(screen.getByRole('toolbar', { name: 'Инструменты карты' })).getByRole('button', { name })

describe('виды справа', () => {
  it('иконка открывает вид, другая ставит свой на его место, второе нажатие закрывает', async () => {
    const user = userEvent.setup()
    render(<Screen />)
    expect(tool('Описание карты')).toHaveAttribute('aria-expanded', 'false')
    expect(tool('Описание карты')).not.toHaveAttribute('aria-controls')

    await user.click(tool('Описание карты'))
    const summary = screen.getByRole('complementary', { name: 'Описание карты' })
    expect(within(summary).getByRole('heading', { level: 2, name: 'Описание карты' })).toBeVisible()
    expect(tool('Описание карты')).toHaveAttribute('aria-expanded', 'true')
    expect(within(summary).getByRole('button', { name: 'Скрыть панель' })).toHaveAttribute(
      'aria-controls',
      tool('Описание карты').getAttribute('aria-controls'),
    )

    await user.click(tool('Легенда'))
    expect(screen.queryByRole('complementary', { name: 'Описание карты' })).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Легенда' })).toBeVisible()
    expect(tool('Описание карты')).toHaveAttribute('aria-expanded', 'false')
    expect(tool('Легенда')).toHaveAttribute('aria-expanded', 'true')

    await user.click(tool('Легенда'))
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(tool('Легенда')).toHaveAttribute('aria-expanded', 'false')
  })

  it('«Скрыть панель» и Esc внутри вида закрывают его, фокус — на его иконке', async () => {
    const user = userEvent.setup()
    render(<Screen />)

    await user.click(tool('Описание карты'))
    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(tool('Описание карты')).toHaveFocus()

    await user.click(tool('Легенда'))
    act(() => screen.getByRole('separator', { name: 'Ширина панели' }).focus())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(tool('Легенда')).toHaveFocus()
  })

  it('описание: название без статуса, версия строкой со статусом словом, поля по порядку, авторы — каждый своей строкой', async () => {
    const user = userEvent.setup()
    const { container } = render(<Screen />)
    await user.click(tool('Описание карты'))
    const summary = within(screen.getByRole('complementary', { name: 'Описание карты' }))

    expect(summary.getByRole('heading', { level: 3, name: 'Запись к врачу' })).toBeVisible()
    expect(summary.queryByText('черновик')).not.toBeInTheDocument()

    const version = within(summary.getByRole('region', { name: 'Версия' }))
    expect(version.getByRole('term')).toHaveTextContent('Версия')
    expect(version.getByRole('definition')).toHaveTextContent('Текущая — черновик')
    const versions = version.getByRole('button', { name: 'Другие версии' })
    expect(versions).toHaveAttribute('aria-disabled', 'true')
    expect(versions).toHaveAttribute('data-tip', 'Зафиксированных версий пока нет')
    await user.click(versions)
    expect(screen.getByRole('complementary', { name: 'Описание карты' })).toBeVisible()

    const terms = summary.getAllByRole('term').map((term) => term.textContent)
    expect(terms).toEqual([
      'Версия',
      'Целевая система',
      'Модальность',
      'Чем процесс кончается',
      'Авторы',
    ])
    const authors = summary.getAllByRole('definition').at(-1)
    expect(within(authors as HTMLElement).getByText('Аналитик проекта')).toBeVisible()
    expect(within(authors as HTMLElement).getByText('Старший администратор')).toBeVisible()
    await expectNoA11yViolations(container)
  })

  it('легенда: лист с плашкой канала и своими знаками, подсказки строк; под листом — клавиши холста', async () => {
    const user = userEvent.setup()
    const { container } = render(<Screen channels={[MAIL, DESK]} />)
    await user.click(tool('Легенда'))
    const view = within(screen.getByRole('complementary', { name: 'Легенда' }))

    const sheet = within(view.getByRole('region', { name: 'Легенда' }))
    const pairs = sheet
      .getAllByRole('term')
      .map((term, index) => [
        term.textContent,
        sheet.getAllByRole('definition')[index]?.textContent,
        term.getAttribute('data-tip'),
      ])
    const lit =
      'Плашка горит, пока точка выбрана: у неё — каналы входа и выхода, у соседей — каналы передачи. Временная — канала нет среди каналов точки'
    expect(pairs).toEqual([
      [
        'Почта',
        'канал точки',
        'Канал точки — значок и слово. Плашки стоят под именем точки в обоих видах, полное имя — в подсказке плашки',
      ],
      ['Почта', 'вход', lit],
      ['Почта', 'выход', lit],
      ['Почта', 'вход и выход', lit],
      ['РегистратураПочта', 'временная плашка', lit],
      ['₽', 'платная услуга вне полиса', 'Свой знак карты: платная услуга вне полиса'],
      ['ЛИС', 'лабораторная система партнёра', 'Свой знак карты: лабораторная система партнёра'],
    ])

    const keys = within(view.getByRole('region', { name: 'Клавиши' }))
    expect(keys.getByRole('heading', { level: 3, name: 'Клавиши' })).toBeVisible()
    expect(
      keys.getAllByRole('term').map((term) =>
        within(term)
          .getAllByText(/./)
          .map((key) => key.textContent),
      ),
    ).toEqual([['Стрелки'], ['Enter'], ['Esc'], ['+', '−', '0'], ['Tab', 'стрелки']])
    expect(keys.getAllByRole('definition').map((item) => item.textContent)).toEqual([
      'перейти к соседнему знаку: вправо и влево — по дорожке, вверх и вниз — на соседнюю',
      'выбрать знак и открыть его панель, ещё раз — снять выбор',
      'закрыть по шагам: меню, карточку, режим, поле, строку, список, панель, выбор',
      'сделать карту крупнее, мельче или показать целиком',
      'пройти по кнопкам островка: стрелки, Home и End; в меню Tab закрывает',
    ])
    await expectNoA11yViolations(container)
  })

  it('легенда: стандартные знаки карты группами — узлы, каналы, линии, зоны, свои; подсказка — как у знака', async () => {
    const user = userEvent.setup()
    const map: XpmMap = {
      ...MAP,
      nodes: [
        { id: '1', type: 'point', lane: 'p', name: 'Выбор врача' },
        { id: 'С1', type: 'event', lane: 'p', name: 'Запись создана', role: 'веха' },
      ],
      links: [{ from: '1', to: 'С1', type: 'ток' }],
      zones: [{ id: 'z1', kind: 'серая зона', from: '1', to: '1' }],
      legend: [{ sign: '₽', meaning: 'платная услуга вне полиса' }],
    }
    const { container } = render(<Screen map={map} channels={[MAIL]} />)
    await user.click(tool('Легенда'))
    const sheet = within(screen.getByRole('region', { name: 'Легенда' }))

    expect(sheet.getAllByRole('definition').map((item) => item.textContent)).toEqual([
      'ключевая точка',
      'событие',
      'канал точки',
      'вход',
      'выход',
      'вход и выход',
      'временная плашка',
      'линия тока',
      'серая зона',
      'платная услуга вне полиса',
    ])
    const tip = (text: string) => sheet.getByText(text).getAttribute('data-tip')
    expect(tip('событие')).toBe(
      'Событие — мгновенное изменение: старт, веха, управляющее событие, зарубка или внешний сигнал',
    )
    expect(tip('линия тока')).toBe('Сплошная линия тока — переход обеспечен, ничто не держит поток')
    expect(tip('серая зона')).toBe(
      'Серая зона — понимание мутное. Пока она есть, карта не закончена',
    )
    await expectNoA11yViolations(container)
  })

  it('без каналов и своих знаков листа нет — только клавиши', async () => {
    const user = userEvent.setup()
    render(<Screen map={{ ...MAP, legend: [] }} />)
    await user.click(tool('Легенда'))
    const view = within(screen.getByRole('complementary', { name: 'Легенда' }))

    expect(view.queryByRole('region', { name: 'Легенда' })).not.toBeInTheDocument()
    expect(view.getByRole('region', { name: 'Клавиши' })).toBeVisible()
  })
})
