import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import type { SideView } from '../config/views'
import type { LegendChannel } from './map-legend'
import type { SearchTarget } from './map-search'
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
function Screen({
  map = MAP,
  channels,
  onOpen = () => undefined,
}: {
  map?: XpmMap
  channels?: LegendChannel[]
  onOpen?: (target: SearchTarget) => void
}) {
  const [view, setView] = useState<SideView | null>(null)
  const [query, setQuery] = useState('')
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
        <MapSideViews
          view={view}
          map={map}
          channels={channels}
          query={query}
          onQuery={setQuery}
          onOpen={onOpen}
          onClose={() => setView(null)}
        />
      )}
      <SidePanelSlot />
    </SidePanelProvider>
  )
}

const FOUND: XpmMap = {
  ...MAP,
  nodes: [
    { id: '3', type: 'point', lane: 'p', name: 'Дозвон в клинику', note: 'звонит в регистратуру' },
    { id: '4', type: 'point', lane: 'p', name: 'Запись на приём', actions: ['звонит снова'] },
  ],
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
    const dirTip =
      'Без подробностей у плашки канала входа или выхода — знак направления вместо значка канала. Выбрали точку — плашки горят'
    expect(pairs).toEqual([
      [
        'Почта',
        'канал точки',
        'Канал точки — значок и слово. Плашки стоят под именем точки в обоих видах, полное имя — в подсказке плашки',
      ],
      ['ПочтаПочта', 'знак входа или выхода', dirTip],
      ['Почта', 'вход', lit],
      ['Почта', 'выход', lit],
      ['Почта', 'вход и выход', lit],
      ['РегистратураПочта', 'временная плашка', lit],
      ['₽', 'платная услуга вне полиса', 'Свой знак карты: платная услуга вне полиса'],
      ['ЛИС', 'лабораторная система партнёра', 'Свой знак карты: лабораторная система партнёра'],
    ])
    const dirTerm = sheet.getAllByRole('term')[1]
    expect(dirTerm?.innerHTML).toContain('data-quiet=""')
    expect(dirTerm?.innerHTML).toContain('data-side="in"')
    expect(dirTerm?.innerHTML).toContain('data-side="out"')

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
      'знак входа или выхода',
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

  it('поиск: лупа открывает вид, курсор в поле; одна буква — что искать, слово — строки с отрывком, строка открывает элемент', async () => {
    const user = userEvent.setup()
    const opened: SearchTarget[] = []
    const { container } = render(<Screen map={FOUND} onOpen={(target) => opened.push(target)} />)

    await user.click(tool('Поиск по карте'))
    const search = screen.getByRole('complementary', { name: 'Поиск по карте' })
    const field = within(search).getByRole('searchbox', { name: 'Найти на карте' })
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('placeholder', 'Имя знака или слово из него')
    const status = within(search).getByRole('status')
    expect(status).toHaveTextContent(/^Введите слово, его часть или номер точки/)

    await user.type(field, 'з')
    expect(status).toHaveTextContent(/^Введите слово/)
    await user.type(field, 'вонит')
    expect(status).toHaveTextContent('Нашлось: 2')
    const rows = within(search).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      'Дозвон в клиникуУточнение: звонит в регистратуру',
      'Запись на приёмДействия: звонит снова',
    ])
    expect(within(rows[0] as HTMLElement).getByText('звонит', { selector: 'mark' })).toBeVisible()
    await expectNoA11yViolations(container)

    await user.click(within(rows[1] as HTMLElement).getByRole('button'))
    expect(opened).toEqual([{ kind: 'node', id: '4' }])
  })

  it('поиск: ничего не нашлось — запрос в ответе; «Очистить» стирает запрос, курсор остаётся в поле', async () => {
    const user = userEvent.setup()
    render(<Screen map={FOUND} />)

    await user.click(tool('Поиск по карте'))
    const field = screen.getByRole('searchbox', { name: 'Найти на карте' })
    expect(screen.queryByRole('button', { name: 'Очистить' })).not.toBeInTheDocument()
    await user.type(field, ' ыыы ')
    expect(screen.getByRole('status')).toHaveTextContent(
      'По запросу «ыыы» ничего не нашлось. Попробуйте часть слова или номер точки',
    )
    expect(screen.queryByRole('list')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Очистить' }))
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
  })

  it('поиск: открыли снова — прежний запрос выделен, число найденного — в шапке вида', async () => {
    const user = userEvent.setup()
    render(<Screen map={FOUND} />)

    await user.click(tool('Поиск по карте'))
    await user.type(screen.getByRole('searchbox', { name: 'Найти на карте' }), 'дозвон')
    // Число — у заголовка вида; чтецу его говорит строка состояния.
    const search = within(screen.getByRole('complementary', { name: 'Поиск по карте' }))
    expect(search.getByText('1')).toBeVisible()
    expect(search.getByRole('status')).toHaveTextContent('Нашлось: 1')
    await user.click(tool('Поиск по карте'))
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    await user.click(tool('Поиск по карте'))
    const field = screen.getByRole('searchbox', { name: 'Найти на карте' })
    expect(field).toHaveValue('дозвон')
    expect(field).toHaveFocus()
    expect([
      (field as HTMLInputElement).selectionStart,
      (field as HTMLInputElement).selectionEnd,
    ]).toEqual([0, 6])
  })
})
