import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { StageMarks } from '../model/stages'
import { StageBand } from './stage-band'

// Карта в окне начинается на 1600 × 1000 px его содержимого; граница первого этапа — у края карты.
const MARKS: StageMarks = {
  list: [
    { id: 'a', name: 'Обращение', x: 40, label: [40, 14, 260, 58] },
    { id: 'b', name: 'Запись', x: 300, label: [300, 14, 520, 58] },
  ],
  first: 40,
  width: 800,
  height: 400,
}

// Полоса в окне 900 × 600 px с прокруткой scroll: прокрутку, размер видимой части и масштаб на листе даёт браузер,
// которого в тестах нет.
function band(
  scroll: [number, number],
  {
    zoom = 1,
    cover = 0,
    marks = MARKS,
    marked,
  }: { zoom?: number; cover?: number; marks?: StageMarks; marked?: string } = {},
) {
  const frame = document.createElement('section')
  const sheet = document.createElement('div')
  const set = (key: string, value: number) =>
    Object.defineProperty(frame, key, { configurable: true, writable: true, value })
  set('scrollLeft', scroll[0])
  set('scrollTop', scroll[1])
  set('clientWidth', 900)
  set('clientHeight', 600)
  const { container } = render(
    <StageBand
      marks={marks}
      zoom={zoom}
      frame={{ current: frame }}
      sheet={{ current: sheet }}
      cover={cover}
      width={800}
      height={480}
      marked={marked}
    />,
  )
  return {
    container,
    html: () => container.innerHTML,
    scrollTo: (left: number, top: number) => {
      set('scrollLeft', left)
      set('scrollTop', top)
      fireEvent.scroll(frame)
    },
    // MapView пишет масштаб на экране в стиль листа с каждым кадром плавного перехода.
    zoomTo: (value: number) => sheet.style.setProperty('--map-z', String(value)),
  }
}

// Отрезки полосы: [у имени есть место в окне, имя влезает целиком].
const cuts = (html: string) =>
  (html.match(/class="xpm-stage-cut"[^>]*/g) ?? []).map((cut) => [
    cut.includes('data-show="true"'),
    cut.includes('data-fit="true"'),
  ])
const names = (html: string) => [...html.matchAll(/data-name="([^"]*)"/g)].map(([, name]) => name)
const edges = (html: string) => html.split('class="xpm-stage-edge"').length - 1

afterEach(() => vi.restoreAllMocks())

describe('полоса этапов', () => {
  it('подписи этапов читаются — полосы нет; ушли за верх окна — полоса с именами обоих этапов', async () => {
    const { container, html, scrollTo } = band([1560, 950])

    expect(html()).toContain('aria-hidden="true"')
    expect(html()).not.toContain('data-on')
    expect(names(html())).toEqual(['Обращение', 'Запись'])
    // Граница у края карты не рисуется — только у второго этапа.
    expect(edges(html())).toBe(1)

    scrollTo(1560, 1100)
    expect(html()).toContain('data-on="true"')
    expect(cuts(html())).toEqual([
      [true, true],
      [true, true],
    ])
    await expectNoA11yViolations(container)
  })

  it('мелкий масштаб: подпись не прочитать — полоса видна и у верха карты; имени без места в отрезке нет', () => {
    // Имя — по 10 px на букву: «Обращению» в отрезке 65 px места нет, «Записи» в 125 px — есть.
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
      return (this.getAttribute('data-name')?.length ?? 0) * 10
    })
    const { html } = band([1560, 950], { zoom: 0.25 })

    expect(html()).toContain('data-on="true"')
    expect(cuts(html())).toEqual([
      [true, false],
      [true, true],
    ])
  })

  it('в плавном переходе полоса идёт за масштабом на листе, а не за конечным', async () => {
    const { html, zoomTo } = band([1560, 950])
    expect(html()).toContain('--band-z: 1;')

    zoomTo(0.25)
    await waitFor(() => expect(html()).toContain('data-on="true"'))
    expect(html()).toContain('--band-z: 0.25;')
  })

  it('под правой панелью этапа не видно: отрезок, от которого осталось меньше 24 px, — без имени', () => {
    // Видно 1560…2460 px, панель закрывает правые 550: отрезок второго этапа (1900…2400) виден на 10 px.
    const { html } = band([1560, 1100], { cover: 550 })

    expect(cuts(html())).toEqual([
      [true, true],
      [false, false],
    ])
  })

  it('этап среза момента отмечен в полосе — его отрезок, и только он', () => {
    const { html } = band([1560, 1100], { marked: 'b' })

    expect(
      html()
        .match(/class="xpm-stage-cut"[^>]*/g)
        ?.map((cut) => cut.includes('data-slice')),
    ).toEqual([false, true])
  })

  it('ref окна при первом показе ещё пуст — полоса слушает прокрутку окна, в котором стоит', () => {
    const sheet = document.createElement('div')
    render(
      <section aria-label="окно">
        <StageBand
          marks={MARKS}
          zoom={1}
          frame={{ current: null }}
          sheet={{ current: sheet }}
          cover={0}
          width={800}
          height={480}
        />
      </section>,
    )
    const frame = screen.getByRole('region', { name: 'окно' })
    const set = (key: string, value: number) =>
      Object.defineProperty(frame, key, { configurable: true, writable: true, value })
    set('clientWidth', 900)
    set('clientHeight', 600)
    set('scrollLeft', 1560)
    set('scrollTop', 1100)
    fireEvent.scroll(frame)

    expect(screen.getByRole('region', { name: 'окно' }).innerHTML).toContain('data-on="true"')
  })

  it('ширина имён мерится раз на этапы: прокрутка и масштаб её не читают', async () => {
    const read = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(50)
    const { html, scrollTo, zoomTo } = band([1560, 950])
    const measured = read.mock.calls.length

    scrollTo(1560, 1100)
    zoomTo(0.5)
    await waitFor(() => expect(html()).toContain('--band-z: 0.5;'))
    expect(measured).toBe(2)
    expect(read.mock.calls).toHaveLength(measured)
  })

  it('смена масштаба окна полосу не пересобирает: слушатель прокрутки тот же', () => {
    const frame = document.createElement('section')
    const listen = vi.spyOn(frame, 'addEventListener')
    const props = {
      marks: MARKS,
      frame: { current: frame },
      sheet: { current: document.createElement('div') },
      cover: 0,
      width: 800,
      height: 480,
    }
    const { rerender } = render(<StageBand {...props} zoom={1} />)
    rerender(<StageBand {...props} zoom={0.5} />)

    expect(listen.mock.calls.filter(([type]) => type === 'scroll')).toHaveLength(1)
  })

  it('без этапов полосы нет', () => {
    const { container } = band([0, 0], { marks: { ...MARKS, list: [] } })

    expect(container).toBeEmptyDOMElement()
  })
})
