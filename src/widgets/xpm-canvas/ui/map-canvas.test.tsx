import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Layout } from '../lib/layout'
import { type LayoutRequest, layOutJob } from '../lib/layout-job'
import type { MapSelection } from '../model/selection'
import { event, flow, lane, makeMap, point, stubTextSizes, touch, trigger } from '../testing'
import { MapCanvas } from './map-canvas'
import type { IslandMode } from './map-island'

const CLINIC = makeMap({
  lanes: [
    lane('a', { name: 'Пациент', rows: [{ id: 'r1', name: 'САЙТ' }] }),
    lane('b', { name: 'Сайт клиники', form: 'машина', external: true }),
  ],
  stages: [{ id: 'э1', name: 'Выбор', from: '1' }],
  nodes: [
    point('1', 'a', { optional: true, joint: ['Опекун'] }),
    trigger('Т1'),
    point('2', 'b', { edge: 'начало', control: 'вне контроля', wip: true }),
    point('3', 'a', { edge: 'продолжение' }),
    event('С1', 'a', { role: 'веха', attach: '1' }),
    event('С2', 'b'),
  ],
  links: [
    flow('1', 'Т1'),
    flow('Т1', '3', { label: 'да', style: 'штриховая' }),
    touch('1', '2', { channel: 'mail', delay: { time: 'сутки' } }),
    flow('С2', '3', { label: 'потом' }),
  ],
  channels: [{ id: 'mail', name: 'Почта' }],
  zones: [
    { id: 'z1', kind: 'серая зона', from: '3', to: '3', lanes: ['b'] },
    { id: 'z2', kind: 'белое пятно', from: '1', to: '1', lanes: ['a'] },
  ],
  corridors: [{ id: 'k1', from: 'С1', event: 'С2', note: 'Ждёт визита' }],
})

// Страница вокруг холста: держит выбор и показывает его текстом.
function Harness({ map, onPassport }: { map: XpmMap; onPassport?: () => void }) {
  const [selected, setSelected] = useState<MapSelection | null>(null)
  return (
    <>
      <MapCanvas
        name="Карта"
        slug="zapis"
        map={map}
        selected={selected}
        onSelect={setSelected}
        onPassport={onPassport}
      />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
    </>
  )
}

function setup(map = CLINIC) {
  const { container, rerender, unmount } = render(<Harness map={map} />)
  const { innerHTML: html } = container
  return {
    ...{ container, html, unmount },
    user: userEvent.setup(),
    show: (next: XpmMap) => rerender(<Harness map={next} />),
    count: (className: string) => html.split(`class="${className}"`).length - 1,
    selection: () => screen.getByRole('status', { name: 'выбор' }),
  }
}

const sheet = () => within(screen.getByRole('region', { name: 'Карта' }))

beforeEach(() => stubTextSizes())

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('карта на холсте', () => {
  it('знаки, подписи зон и дорожки — кнопками; у знака вид и имя, без номера', async () => {
    const { container } = setup()
    const names = sheet()
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? button.textContent)

    expect(names).toEqual([
      'Серая зона',
      'Белое пятно',
      'Точка «Точка 1»',
      'Триггер «Точка Т1»',
      'Точка «Точка 2»',
      'Точка «Точка 3»',
      'Событие «Точка С1»',
      'Событие «Точка С2»',
      'Коридор после «Точка С1»',
      'Пациент',
      'Сайт клиники',
    ])
    expect(
      within(sheet().getByRole('list', { name: 'Дорожки' })).getAllByRole('listitem')[1],
    ).toHaveTextContent('Сайт клиникивнешний')
    await expectNoA11yViolations(container)
  })

  it('на листе — все подписи: этап, ряд, участники, линии, канал, задержка, зоны, коридор', () => {
    setup()

    for (const text of [
      ...['Выбор', 'САЙТ', '+ Опекун', 'да', 'потом', 'Почта', 'сутки'],
      ...['Серая зона', 'Белое пятно', '?', 'Ждёт визита'],
    ]) {
      expect(sheet().getByText(text), text).toBeInTheDocument()
    }
  })

  it('на листе — все линии и знаки по их виду', () => {
    const { count, html } = setup()

    // четыре линии, «шляпка» и две стрелки границ: взаимодействие и ножка вехи — точками
    expect(count('xpm-line xpm-dots')).toBe(2)
    expect(count('xpm-arrow')).toBe(6)
    expect(html.match(/stroke-dasharray/g)).toHaveLength(1)
    expect(count('xpm-gray-zone')).toBe(1)
    expect(count('xpm-unknown-zone')).toBe(1)
    expect(count('xpm-corridor')).toBe(1)
    expect(count('xpm-solid')).toBe(2)
    expect(count('xpm-hollow')).toBe(4)
    expect(count('xpm-ring')).toBe(1)
  })

  it('лист и окно — по размеру раскладки; подпись стоит под знаком, у вехи — справа от него', () => {
    setup()
    const sign = screen.getByRole('button', { name: 'Точка «Точка 3»' })
    const milestone = screen.getByRole('button', { name: 'Событие «Точка С1»' })

    expect(sign).toHaveStyle({ width: '32px', height: '32px' })
    expect(milestone).toHaveStyle({ width: '38.4px', height: '38.4px' })
  })
})

describe('выбор', () => {
  it('нажатие на знак отдаёт узел наружу, на имя дорожки — дорожку', async () => {
    const { user, selection } = setup()
    const sign = screen.getByRole('button', { name: 'Точка «Точка 2»' })
    const role = screen.getByRole('button', { name: 'Пациент' })

    await user.click(sign)
    expect(selection()).toHaveTextContent('node 2')
    expect(sign).toHaveAttribute('aria-pressed', 'true')
    expect(role).toHaveAttribute('aria-pressed', 'false')

    await user.click(role)
    expect(selection()).toHaveTextContent('lane a')
    expect(sign).toHaveAttribute('aria-pressed', 'false')
    expect(role).toHaveAttribute('aria-pressed', 'true')
  })

  it('узел и дорожка с одним id — разный выбор', async () => {
    const { user } = setup(
      makeMap({ lanes: [lane('1', { name: 'Роль' })], nodes: [point('1', '1')] }),
    )

    await user.click(screen.getByRole('button', { name: 'Роль' }))

    expect(screen.getByRole('button', { name: 'Роль' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Точка «Точка 1»' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('в режиме Esc на карте сначала выходит из режима — выбор остаётся, — потом снимает выбор', async () => {
    const cancelled = vi.fn()
    function Moded() {
      const [selected, setSelected] = useState<MapSelection | null>(null)
      const [mode, setMode] = useState<IslandMode | null>({
        text: 'Выберите второй узел',
        onCancel: () => {
          cancelled()
          setMode(null)
        },
      })
      return (
        <>
          <MapCanvas
            name="Карта"
            slug="zapis"
            map={CLINIC}
            selected={selected}
            onSelect={setSelected}
            mode={mode}
          />
          <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
        </>
      )
    }
    const user = userEvent.setup()
    render(<Moded />)
    const selection = () => screen.getByRole('status', { name: 'выбор' })

    await user.click(screen.getByRole('button', { name: 'Точка «Точка 2»' }))
    await user.keyboard('{Escape}')
    expect(cancelled).toHaveBeenCalledOnce()
    expect(selection()).toHaveTextContent('node 2')
    await user.keyboard('{Escape}')
    expect(selection()).toHaveTextContent('нет')
  })

  it('Esc и нажатие на пустое место снимают выбор', async () => {
    const { user, selection } = setup()

    await user.click(screen.getByRole('button', { name: 'Точка «Точка 2»' }))
    await user.keyboard('{Escape}')
    expect(selection()).toHaveTextContent('нет')

    await user.click(screen.getByRole('button', { name: 'Точка «Точка 2»' }))
    await user.click(screen.getByRole('region', { name: 'Карта' }))
    expect(selection()).toHaveTextContent('нет')
  })
})

describe('масштаб', () => {
  const reduced = () =>
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      ...window.matchMedia('(prefers-reduced-motion: reduce)'),
      matches: true,
    })
  const scale = () =>
    within(screen.getByRole('toolbar', { name: 'Инструменты карты' })).getByRole('status')
  const tool = (name: string) => screen.getByRole('button', { name })

  it('кнопок масштаба нет: «+» и «−» меняют его по ступеням, островок показывает число', async () => {
    reduced()
    const { user } = setup()
    expect(scale()).toHaveTextContent('75 %')
    expect(screen.queryByRole('button', { name: 'Приблизить' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Отдалить' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('region', { name: 'Карта' }))
    await user.keyboard('+')
    expect(scale()).toHaveTextContent('100 %')
    await user.keyboard('--')
    expect(scale()).toHaveTextContent('50 %')
  })

  it('«Вся карта» на островке: окно теста без размера — самый мелкий масштаб', async () => {
    reduced()
    const { user } = setup()
    expect(tool('Вся карта')).toHaveAttribute('data-tip', 'Вся карта')

    await user.click(tool('Вся карта'))
    expect(scale()).toHaveTextContent('10 %')
  })
})

describe('подробности', () => {
  const NOTED = makeMap({
    lanes: [
      lane('a', { name: 'Пациент', rows: [{ id: 'r1', name: 'САЙТ' }] }),
      lane('b', { name: 'Регистратура', external: true }),
    ],
    nodes: [
      point('1', 'a', { name: 'Запись', note: 'с телефона' }),
      point('2', 'b', { name: 'Приём' }),
      event('С1', 'a', { role: 'веха', attach: '1' }),
      event('С2', 'b', { name: 'Отмена' }),
    ],
    links: [flow('1', '2', { label: 'потом' }), flow('С2', '2')],
    corridors: [{ id: 'k1', from: 'С1', event: 'С2', note: 'Ждёт визита' }],
  })
  const details = () => screen.getByRole('button', { name: 'Подробности' })

  it('по умолчанию нажаты; отжали — общий вид: без уточнения, имён рядов и заметок коридоров, подписи линий остаются; номеров нет ни в одном виде', async () => {
    const { user, container } = setup(NOTED)

    expect(details()).toHaveAttribute('aria-pressed', 'true')
    expect(details()).toHaveAttribute('aria-keyshortcuts', 'Control+Q Alt+Q')
    expect(sheet().getByText('Запись')).toBeInTheDocument()
    expect(sheet().queryByText(', 1')).not.toBeInTheDocument()
    expect(sheet().getByText('с телефона')).toBeInTheDocument()
    expect(sheet().getByText('САЙТ')).toBeInTheDocument()
    expect(sheet().getByText('Ждёт визита')).toBeInTheDocument()
    expect(sheet().getByText('внешний')).toBeInTheDocument()

    await user.click(details())
    expect(details()).toHaveAttribute('aria-pressed', 'false')
    expect(sheet().getByText('Запись')).toBeInTheDocument()
    expect(sheet().queryByText(', 1')).not.toBeInTheDocument()
    expect(sheet().queryByText('с телефона')).not.toBeInTheDocument()
    expect(sheet().queryByText(', С2')).not.toBeInTheDocument()
    expect(sheet().queryByText('САЙТ')).not.toBeInTheDocument()
    expect(sheet().queryByText('Ждёт визита')).not.toBeInTheDocument()
    expect(sheet().queryByText('внешний')).not.toBeInTheDocument()
    expect(sheet().getByText('потом')).toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(details())
    expect(sheet().queryByText(', 1')).not.toBeInTheDocument()
    expect(sheet().getByText('с телефона')).toBeInTheDocument()
  })

  it('Ctrl+Q и Alt+Q меняют вид со знака и с островка; повтор клавиши вид не меняет, а клавиша браузеру не уходит', async () => {
    const { user } = setup(NOTED)
    const sign = () => sheet().getByRole('button', { name: 'Точка «Запись»' })

    sign().focus()
    await user.keyboard('{Control>}q{/Control}')
    expect(details()).toHaveAttribute('aria-pressed', 'false')
    expect(sign()).toHaveFocus()

    details().focus()
    await user.keyboard('{Alt>}q{/Alt}')
    expect(details()).toHaveAttribute('aria-pressed', 'true')
    expect(fireEvent.keyDown(details(), { code: 'KeyQ', ctrlKey: true, repeat: true })).toBe(false)
    expect(details()).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Control>}{Shift>}q{/Shift}{/Control}')
    expect(details()).toHaveAttribute('aria-pressed', 'true')
  })

  it('табличка паспорта — только с подробностями', async () => {
    const user = userEvent.setup()
    render(<Harness map={NOTED} onPassport={vi.fn()} />)
    expect(sheet().getByRole('button', { name: 'Описание карты' })).toBeInTheDocument()

    await user.click(details())
    expect(sheet().queryByRole('button', { name: 'Описание карты' })).not.toBeInTheDocument()
  })

  it('смена вида плавно: прежний вид гаснет тенью, знаки в ней не найти; после переезда тени нет', () => {
    vi.useFakeTimers()
    const root = document.documentElement.style
    root.setProperty('--motion-transition-mapView', '200ms ease')
    onTestFinished(() => {
      root.removeProperty('--motion-transition-mapView')
      vi.useRealTimers()
    })
    const instant: boolean[] = []
    stubTextSizes({}, (element) => {
      if (element.classList.contains('xpm-map')) instant.push(element.hasAttribute('data-instant'))
    })
    const { container } = setup(NOTED)
    const addresses = () => {
      const { innerHTML } = container
      return innerHTML.split('data-node="').length - 1
    }

    fireEvent.click(details())
    expect(details()).toHaveAttribute('aria-pressed', 'false')
    expect(container.innerHTML).toContain('data-fold="a"')
    expect(instant.filter(Boolean)).toHaveLength(0)
    expect(sheet().getByText('с телефона')).toBeInTheDocument()
    expect(sheet().getAllByRole('button', { name: 'Точка «Запись»' })).toHaveLength(1)
    expect(addresses()).toBe(4)

    act(() => {
      vi.advanceTimersByTime(280)
    })
    expect(container.innerHTML).not.toContain('data-fold')
    expect(sheet().queryByText('с телефона')).not.toBeInTheDocument()
    expect(addresses()).toBe(4)
  })

  it('смена вида без движения вида — сразу: на её кадр переезд выключен; новая карта в том же виде переезжает, как прежде', async () => {
    const { user, container, show } = setup(NOTED)
    const instant: boolean[] = []
    stubTextSizes({}, (element) => {
      if (element.classList.contains('xpm-map')) instant.push(element.hasAttribute('data-instant'))
    })

    await user.click(details())
    expect(instant.filter(Boolean)).toHaveLength(1)
    expect(container.innerHTML).not.toContain('data-instant')

    show(makeMap({ ...NOTED, nodes: [...NOTED.nodes, point('3', 'b')] }))
    expect(screen.getByRole('button', { name: 'Точка «Точка 3»' })).toBeInTheDocument()
    expect(sheet().queryByText(', 1')).not.toBeInTheDocument()
    expect(instant.filter(Boolean)).toHaveLength(1)
  })
})

describe('табличка паспорта', () => {
  const PASSPORT = {
    ...CLINIC,
    map: {
      ...CLINIC.map,
      system: 'Сеть клиник',
      pair: 'zapis-kak-budet',
      authors: ['Аналитик', 'Администратор'],
    },
  }
  // Размер листа — из разметки: у листа нет роли.
  const stageSize = (html: string) => {
    const [, width = '', height = ''] =
      /class="xpm-stage" style="[^"]*width: ([\d.]+)px; height: ([\d.]+)px/.exec(html) ?? []
    return [Number(width), Number(height)]
  }

  it('под дорожками — название и поля паспорта строками; нажатие открывает описание, выбора не трогает', async () => {
    const onPassport = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<Harness map={PASSPORT} onPassport={onPassport} />)
    const plate = sheet().getByRole('button', { name: 'Описание карты' })

    expect(plate).toHaveTextContent(
      [
        'Название процесса',
        'Карта',
        'Целевая система',
        'Сеть клиник',
        'Модальность',
        'как есть',
        'Пара',
        'zapis-kak-budet',
        'Авторы',
        'Аналитик',
        'Администратор',
      ].join(''),
      { normalizeWhitespace: false },
    )
    expect(plate).toHaveAttribute('tabindex', '-1')
    await user.click(screen.getByRole('button', { name: 'Точка «Точка 2»' }))
    await user.click(plate)
    expect(onPassport).toHaveBeenCalledOnce()
    expect(screen.getByRole('status', { name: 'выбор' })).toHaveTextContent('node 2')
    await expectNoA11yViolations(container)
  })

  it('лист растёт на табличку: «Вся карта» держит в виду и её; без обработчика таблички нет', () => {
    const view = render(<Harness map={PASSPORT} />)
    expect(sheet().queryByRole('button', { name: 'Описание карты' })).not.toBeInTheDocument()
    const [, height = 0] = stageSize(view.container.innerHTML)
    expect(height).toBeGreaterThan(0)
    view.unmount()

    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(120)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(5000)
    const { container } = render(<Harness map={PASSPORT} onPassport={vi.fn()} />)
    expect(stageSize(container.innerHTML)).toEqual([5000, height + 16 + 120])
    expect(sheet().getByRole('button', { name: 'Описание карты' })).toHaveStyle({
      top: `${height + 16}px`,
    })
  })
})

describe('раскладка и замер', () => {
  // Наблюдатель размеров, который срабатывает по команде теста.
  function observer() {
    const fired: (() => void)[] = []
    const closed = vi.fn()
    class Observer {
      readonly observe = vi.fn()
      readonly unobserve = vi.fn()
      readonly disconnect = closed
      constructor(update: () => void) {
        fired.push(update)
      }
    }
    vi.stubGlobal('ResizeObserver', Observer)
    return { closed, fire: () => act(() => fired.at(-1)?.()) }
  }

  it('размеры текстов изменились — карта раскладывается заново, а те же — нет', () => {
    const { fire } = observer()
    const { container } = setup(makeMap({ lanes: [lane('a')], nodes: [point('1'), point('2')] }))
    const before = container.innerHTML

    fire()
    expect(container.innerHTML).toBe(before)

    stubTextSizes({ label: [6, 9] })
    fire()
    expect(container.innerHTML).not.toBe(before)
  })

  it('другая карта — другие тексты и раскладка; наблюдатель прежней снят', () => {
    const { closed } = observer()
    const { show, unmount } = setup()

    show(makeMap({ nodes: [point('9')] }))
    expect(screen.getByRole('button', { name: 'Точка «Точка 9»' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Точка «Точка 1»' })).not.toBeInTheDocument()
    expect(closed).toHaveBeenCalledOnce()

    unmount()
    expect(closed).toHaveBeenCalledTimes(2)
  })

  it('карта без узлов — дорожки и что делать дальше', () => {
    setup(makeMap({ lanes: [lane('a', { name: 'Пациент' })], nodes: [] }))

    expect(screen.getByRole('button', { name: 'Пациент' })).toBeInTheDocument()
    expect(screen.getByText(/^Здесь появится карта процесса\./)).toBeInTheDocument()
  })

  it('пока грузится шрифт — «Карта открывается»; карта раскладывается один раз, когда он загрузится', async () => {
    let loaded: () => void = () => undefined
    const ready = new Promise<void>((resolve) => {
      loaded = resolve
    })
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { status: 'loading', ready },
    })
    onTestFinished(() => {
      Reflect.deleteProperty(document, 'fonts')
    })
    const laid = vi.spyOn(Layout.prototype, 'result')
    setup()

    expect(screen.getByText('Карта открывается')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Карта' })).not.toBeInTheDocument()
    expect(laid).not.toHaveBeenCalled()

    await act(async () => {
      loaded()
      await ready
    })

    expect(screen.getByRole('region', { name: 'Карта' })).toBeInTheDocument()
    expect(screen.queryByText('Карта открывается')).not.toBeInTheDocument()
    expect(laid).toHaveBeenCalledTimes(1)
  })

  it('линиям без места в сетке — запасной путь: сообщения нет, карта видна, журнал — в консоли', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const ids = Array.from({ length: 12 }, (_, index) => String(index + 1))
    setup(
      makeMap({
        lanes: [lane('a')],
        nodes: ids.map((id) => point(id)),
        links: [
          ...ids.slice(1).map((id, index) => flow(String(index + 1), id)),
          ...[1, 2, 3, 4, 5, 6].map((k) => flow(String(13 - k), String(k), { back: true })),
        ],
      }),
    )

    expect(screen.queryByText(/нет места/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Точка «Точка 12»' })).toBeInTheDocument()
    expect(warn).toHaveBeenCalledWith(
      'Раскладка ослабила правила:',
      expect.arrayContaining([expect.stringMatching(/поверх чужих линий$/)]),
    )
  })

  it('карта, которую не разложить, — причина словами реестра вместо холста; «Повторить» раскладывает заново', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(Layout.prototype, 'result').mockImplementationOnce(() => {
      throw new Error('сбой')
    })
    const { user } = setup(makeMap({ nodes: [point('1')] }))

    expect(
      screen.getByText('Кабинет не открыл карту: сбой при построении. Проект и его карты на месте'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(error).toHaveBeenCalledWith('Раскладка не удалась:', 'Error: сбой')

    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(screen.getByRole('region', { name: 'Карта' })).toBeInTheDocument()
  })

  it('линии и знаки рисунком не называются: имена дают кнопки и подписи', () => {
    setup()

    expect(screen.queryAllByRole('img')).toEqual([])
  })
})

describe('раскладка в фоне', () => {
  interface Fake {
    readonly posted: LayoutRequest[]
    terminated: boolean
    answer: () => void
    fail: (message: string) => void
  }

  // Воркер холста без потока: запросы копит, считает по команде теста.
  function workers() {
    const made: Fake[] = []
    class FakeWorker extends EventTarget implements Fake {
      readonly posted: LayoutRequest[] = []
      terminated = false
      constructor() {
        super()
        made.push(this)
      }
      postMessage(request: LayoutRequest) {
        this.posted.push(request)
      }
      terminate() {
        this.terminated = true
      }
      answer() {
        const request = this.posted.at(-1)
        if (request) this.dispatchEvent(new MessageEvent('message', { data: layOutJob(request) }))
      }
      fail(message: string) {
        this.dispatchEvent(new ErrorEvent('error', { message, cancelable: true }))
      }
    }
    vi.stubGlobal('Worker', FakeWorker)
    return made
  }

  // Своя карта на тест: раскладки, посчитанные в одном тесте, память вкладки другому не отдаёт. Имя ряда видно
  // только с подробностями.
  const own = (tag: string, more = 0) =>
    makeMap({
      lanes: [lane('ф', { rows: [{ id: 'р', name: `Ряд ${tag}` }] })],
      nodes: Array.from({ length: 2 + more }, (_, index) => point(`${tag}${index}`, 'ф')),
      links: Array.from({ length: 1 + more }, (_, index) =>
        flow(`${tag}${index}`, `${tag}${index + 1}`),
      ),
    })
  const asked = (made: Fake[], index: number, count: number) =>
    waitFor(() => expect(made[index]?.posted).toHaveLength(count))

  it('пока воркер считает — «Карта открывается», потом карта; другой вид он считает заранее', async () => {
    const made = workers()
    setup(own('а'))

    expect(screen.getByText('Карта открывается')).toBeInTheDocument()
    await asked(made, 0, 1)
    expect(made[0]?.posted[0]?.level).toBe('details')
    made[0]?.answer()

    expect(await screen.findByRole('region', { name: 'Карта' })).toBeInTheDocument()
    expect(screen.queryByText('Карта открывается')).not.toBeInTheDocument()
    await asked(made, 0, 2)
    expect(made[0]?.posted[1]?.level).toBe('overview')
  })

  it('смена вида, пока воркер считает другой вид: прежний вид стоит, плавная смена — когда он ответит', async () => {
    const root = document.documentElement.style
    root.setProperty('--motion-transition-mapView', '200ms ease')
    onTestFinished(() => {
      root.removeProperty('--motion-transition-mapView')
    })
    const made = workers()
    const { user, container } = setup(own('ж'))
    await asked(made, 0, 1)
    made[0]?.answer()
    await screen.findByRole('region', { name: 'Карта' })
    await asked(made, 0, 2)

    await user.click(screen.getByRole('button', { name: 'Подробности' }))
    await waitFor(() => expect(made.at(-1)?.posted.at(-1)?.level).toBe('overview'))
    expect(container.innerHTML).not.toContain('data-fold')
    expect(sheet().getAllByText('Ряд ж')).toHaveLength(1)
    await act(async () => {
      made.at(-1)?.answer()
      await new Promise((done) => setTimeout(done, 0))
    })

    expect(container.innerHTML).toContain('data-fold="a"')
    expect(sheet().getAllByText('Ряд ж')).toHaveLength(1)
  })

  it('смена вида, которую воркер не посчитал: сообщение со «Повторить», плавной смены нет', async () => {
    const root = document.documentElement.style
    root.setProperty('--motion-transition-mapView', '200ms ease')
    onTestFinished(() => {
      root.removeProperty('--motion-transition-mapView')
    })
    const made = workers()
    const { user, container } = setup(own('з'))
    await asked(made, 0, 1)
    made[0]?.answer()
    await screen.findByRole('region', { name: 'Карта' })
    await asked(made, 0, 2)

    await user.click(screen.getByRole('button', { name: 'Подробности' }))
    await waitFor(() => expect(made.at(-1)?.posted.at(-1)?.level).toBe('overview'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await act(async () => {
      made.at(-1)?.fail('сбой')
      await new Promise((done) => setTimeout(done, 0))
    })

    expect(await screen.findByRole('button', { name: 'Повторить' })).toBeInTheDocument()
    expect(container.innerHTML).not.toContain('data-fold')
  })

  it('посчитанный заранее вид смена вида берёт из памяти, другой холст с той же картой — тоже', async () => {
    const made = workers()
    const map = own('б')
    const { user, unmount } = setup(map)
    await asked(made, 0, 1)
    made[0]?.answer()
    await asked(made, 0, 2)
    made[0]?.answer()

    await user.click(screen.getByRole('button', { name: 'Подробности' }))
    expect(screen.getByRole('button', { name: 'Подробности' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(sheet().queryByText('Ряд б')).not.toBeInTheDocument()
    unmount()
    setup(map)

    expect(sheet().getByText('Ряд б')).toBeInTheDocument()
    expect(made).toHaveLength(1)
    expect(made[0]?.posted).toHaveLength(2)
  })

  it('правка, пока воркер считает: на холсте прежняя раскладка, прежний расчёт остановлен, потом новая', async () => {
    const made = workers()
    const { show } = setup(own('в'))
    await asked(made, 0, 1)
    made[0]?.answer()
    await screen.findByRole('region', { name: 'Карта' })
    await asked(made, 0, 2)

    show(own('в', 1))
    expect(screen.getByRole('button', { name: /Точка в0/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Точка в2/ })).not.toBeInTheDocument()
    await asked(made, 1, 1)
    expect(made[0]?.terminated).toBe(true)
    made[1]?.answer()

    expect(await screen.findByRole('button', { name: /Точка в2/ })).toBeInTheDocument()
  })

  it('ответ воркера на правку, после которой холст снова показал прежнюю карту из памяти, не нужен', async () => {
    const made = workers()
    const first = own('д')
    const { show } = setup(first)
    await asked(made, 0, 1)
    made[0]?.answer()
    await screen.findByRole('region', { name: 'Карта' })
    await asked(made, 0, 2)
    made[0]?.answer()
    show(own('д', 1))
    await asked(made, 0, 3)
    show(first)

    await act(async () => {
      made[0]?.answer()
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(screen.getByRole('button', { name: /Точка д1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Точка д2/ })).not.toBeInTheDocument()
  })

  it('воркер упал — причина словами реестра; «Повторить» считает в новом воркере; холст закрыли — воркер остановлен', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const made = workers()
    const { user, unmount } = setup(own('г'))
    await asked(made, 0, 1)
    made[0]?.fail('нет памяти')

    expect(
      await screen.findByText(
        'Кабинет не открыл карту: сбой при построении. Проект и его карты на месте',
      ),
    ).toBeInTheDocument()
    expect(error).toHaveBeenCalledWith('Раскладка не удалась:', 'нет памяти')
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    await asked(made, 1, 1)
    unmount()

    expect(made[1]?.terminated).toBe(true)
  })
})
