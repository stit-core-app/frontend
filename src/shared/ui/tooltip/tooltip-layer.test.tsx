import { act, fireEvent, render, screen } from '@testing-library/react'
import { TooltipLayer } from './tooltip-layer'

// События — fireEvent: время ведут поддельные часы теста, а userEvent ждёт настоящих.
function setup() {
  vi.useFakeTimers()
  render(
    <>
      <TooltipLayer />
      <button type="button" data-tip="Отменить (Ctrl+Z)">
        Отменить
      </button>
      <button type="button" data-tip="Повторить">
        Повторить
      </button>
      <button type="button" aria-disabled="true" data-tip="Отменять пока нечего">
        Назад
      </button>
      <button type="button" aria-haspopup="menu" aria-expanded="true" data-tip="Добавить">
        Добавить
      </button>
      <button type="button" aria-expanded="true" data-tip="Легенда">
        Легенда
      </button>
      <button type="button" aria-expanded="true" data-tip="Свернуть панель" data-tip-open="">
        Панель
      </button>
      <button type="button" data-tip="Запись к врачу в клинике на Садовой" data-tip-overflow="">
        <span data-tip-clip="">Запись к врачу в клини…</span>
      </button>
      <p>Поле</p>
    </>,
  )
}

const tip = () => screen.queryByRole('tooltip')
const button = (name: string) => screen.getByRole('button', { name })
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}
const point = (target: HTMLElement, clientX = 0, clientY = 0) =>
  fireEvent.pointerMove(target, { clientX, clientY })

afterEach(() => {
  vi.useRealTimers()
})

describe('подсказки data-tip', () => {
  it('прокрутку и размер окна слушает только открытая подсказка', () => {
    const listen = vi.spyOn(window, 'addEventListener')
    const scrolls = () => listen.mock.calls.filter(([type]) => type === 'scroll').length
    setup()
    expect(scrolls()).toBe(0)

    point(button('Отменить'))
    wait(400)

    expect(tip()).toHaveTextContent('Отменить (Ctrl+Z)')
    expect(scrolls()).toBe(1)
    listen.mockRestore()
  })

  it('открытая подсказка встаёт у элемента заново: лист прокрутили, окно сменило размер', () => {
    setup()
    const target = button('Отменить')
    const rect = vi
      .spyOn(target, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(100, 200, 80, 32))
    point(target)
    wait(400)
    const first = tip()?.style.transform

    rect.mockReturnValue(new DOMRect(100, 120, 80, 32))
    fireEvent.scroll(window)
    const scrolled = tip()?.style.transform
    expect(scrolled).not.toBe(first)

    rect.mockReturnValue(new DOMRect(300, 120, 80, 32))
    fireEvent(window, new Event('resize'))
    expect(tip()?.style.transform).not.toBe(scrolled)
  })

  it('по наведению — через 400 мс, уходит с указателем; соседняя сразу после неё — без задержки', () => {
    setup()
    point(button('Отменить'))
    wait(399)
    expect(tip()).toBeNull()
    wait(1)
    expect(tip()).toHaveTextContent('Отменить (Ctrl+Z)')

    point(button('Повторить'))
    expect(tip()).toHaveTextContent('Повторить')
    point(screen.getByText('Поле'))
    expect(tip()).toBeNull()
  })

  it('ушёл раньше 400 мс — подсказки нет', () => {
    setup()
    point(button('Отменить'))
    wait(200)
    point(screen.getByText('Поле'))
    wait(400)
    expect(tip()).toBeNull()
  })

  it('с клавиатуры — сразу; фокус, который поставил кабинет, её не открывает; Esc убирает', () => {
    setup()
    act(() => button('Повторить').focus())
    expect(tip()).toBeNull()

    fireEvent.keyDown(button('Повторить'), { key: 'Tab', shiftKey: true })
    act(() => button('Отменить').focus())
    expect(tip()).toHaveTextContent('Отменить (Ctrl+Z)')
    fireEvent.keyDown(button('Отменить'), { key: 'Escape' })
    expect(tip()).toBeNull()

    fireEvent.keyDown(button('Отменить'), { key: 'Enter' })
    act(() => button('Повторить').focus())
    expect(tip()).toBeNull()
  })

  it('нажатие убирает подсказку; нажатое молчит, пока указатель не сдвинется больше чем на 4 px', () => {
    setup()
    point(button('Отменить'))
    wait(400)
    fireEvent.pointerDown(button('Отменить'), { clientX: 0, clientY: 0 })
    expect(tip()).toBeNull()
    wait(1000)
    expect(tip()).toBeNull()

    point(button('Повторить'), 3, 2)
    wait(400)
    expect(tip()).toBeNull()
    point(button('Повторить'), 20, 2)
    wait(400)
    expect(tip()).toHaveTextContent('Повторить')
  })

  it('у недоступной кнопки — причина, и по нажатию сразу', () => {
    setup()
    fireEvent.pointerDown(button('Назад'))
    expect(tip()).toHaveTextContent('Отменять пока нечего')
  })

  it('у раскрытой кнопки подсказки нет, у кнопки левой панели — есть', () => {
    setup()
    point(button('Добавить'))
    wait(400)
    expect(tip()).toBeNull()
    point(button('Легенда'))
    wait(400)
    expect(tip()).toBeNull()
    point(button('Панель'))
    wait(400)
    expect(tip()).toHaveTextContent('Свернуть панель')
  })

  it('имя целиком — только когда оно сокращено многоточием', () => {
    setup()
    const name = button('Запись к врачу в клини…')
    point(name)
    wait(400)
    expect(tip()).toBeNull()

    const wide = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(240)
    point(screen.getByText('Поле'))
    wait(400)
    point(name)
    wait(400)
    expect(tip()).toHaveTextContent('Запись к врачу в клинике на Садовой')
    wide.mockRestore()
  })
})

// Карта: место подсказок — её видимая часть, справа 360 px под панелью; знак, линия и подпись внутри.
function setupMap({ mute = false } = {}) {
  vi.useFakeTimers()
  render(
    <>
      <TooltipLayer />
      <section
        aria-label="Карта"
        data-tip-room=""
        data-tip-room-right="360"
        data-tip-mute={mute || undefined}
      >
        <button type="button" data-tip="Ключевая точка">
          Знак
        </button>
        <span data-tip="Линия тока" data-tip-at="pointer">
          Линия
        </span>
      </section>
      <button type="button" data-tip="Отменить (Ctrl+Z)">
        Отменить
      </button>
    </>,
  )
  const box = (left: number, top: number, width: number, height: number) =>
    new DOMRect(left, top, width, height)
  vi.spyOn(screen.getByRole('region', { name: 'Карта' }), 'getBoundingClientRect').mockReturnValue(
    box(0, 0, 1000, 700),
  )
  vi.spyOn(button('Знак'), 'getBoundingClientRect').mockReturnValue(box(900, 300, 32, 32))
  vi.spyOn(button('Отменить'), 'getBoundingClientRect').mockReturnValue(box(900, 300, 32, 32))
}

// Где встала подсказка: у happy-dom у неё нет размера, поэтому место — точка её левого верхнего угла.
const placed = () => screen.getByRole('tooltip').style.transform

describe('подсказки карты', () => {
  it('внутри data-tip-mute подсказок нет', () => {
    setupMap({ mute: true })
    point(button('Знак'))
    wait(400)
    expect(tip()).toBeNull()
    point(screen.getByText('Линия'))
    wait(400)
    expect(tip()).toBeNull()
  })

  it('в data-tip-room подсказка не заходит под панель справа; вне его — до края окна', () => {
    setupMap()
    point(button('Знак'))
    wait(400)
    expect(tip()).toHaveTextContent('Ключевая точка')
    expect(placed()).toBe('translate(632px, 292px)')

    point(screen.getByText('Линия'), 10, 10)
    point(button('Отменить'))
    wait(400)
    expect(placed()).toBe('translate(916px, 292px)')
  })

  it('data-tip-at="pointer" — подсказка над указателем и идёт за ним', () => {
    setupMap()
    const line = screen.getByText('Линия')
    point(line, 300, 200)
    wait(400)
    expect(tip()).toHaveTextContent('Линия тока')
    expect(placed()).toBe('translate(300px, 188px)')
    point(line, 340, 210)
    expect(placed()).toBe('translate(340px, 198px)')
  })

  it('колесо в data-tip-room гасит подсказку; новая — после сдвига указателя больше чем на 4 px', () => {
    setupMap()
    point(button('Знак'), 100, 100)
    wait(400)
    fireEvent.wheel(button('Знак'))
    expect(tip()).toBeNull()

    point(button('Знак'), 103, 102)
    wait(400)
    expect(tip()).toBeNull()
    point(button('Знак'), 110, 100)
    wait(400)
    expect(tip()).toHaveTextContent('Ключевая точка')
  })

  it('колесо вне data-tip-room подсказку не трогает', () => {
    setupMap()
    point(button('Отменить'))
    wait(400)
    fireEvent.wheel(button('Отменить'))
    expect(tip()).toHaveTextContent('Отменить (Ctrl+Z)')
  })
})
