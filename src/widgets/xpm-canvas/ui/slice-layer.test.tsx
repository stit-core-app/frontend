import { act, render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { MomentSlice } from '../model/slice'
import { SliceLayer } from './slice-layer'

// Срез у точки 1 на 320 × 64 px карты; в столбце — точка 2 одновременно и точка 3 по порядку.
const SLICE: MomentSlice = {
  x0: 291.2,
  x1: 348.8,
  window: false,
  depth: 400,
  tag: '',
  rings: [
    { id: '1', x: 320, y: 64, kind: 'sel', note: '', full: '' },
    { id: '2', x: 320, y: 192, kind: 'strong', note: 'одновременно — встреча', full: '' },
    {
      id: '3',
      x: 330,
      y: 320,
      kind: 'weak',
      note: 'тот же столбец — по порядку',
      full: 'тот же столбец — по порядку: «Запись» → «Звонок»',
    },
  ],
  stage: null,
}

// Окно 900 × 600 px с картой у начала: подписи — по 100 × 18 px на экране; лист — пустой или тот, что дал тест.
function layer(slice: MomentSlice, zoom = 1, sheet = document.createElement('div')) {
  const frame = document.createElement('section')
  for (const [key, value] of Object.entries({
    scrollLeft: 1500,
    scrollTop: 900,
    clientWidth: 900,
    clientHeight: 600,
  })) {
    Object.defineProperty(frame, key, { configurable: true, value })
  }
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(18)
  return render(
    <SliceLayer
      slice={slice}
      zoom={zoom}
      frame={{ current: frame }}
      sheet={{ current: sheet }}
      cover={0}
      width={800}
      height={480}
    />,
  )
}

const rings = (html: string) =>
  [...html.matchAll(/class="xpm-slice-ring"[^>]*data-kind="(\w+)"/g)].map(([, kind]) => kind)
const placed = (html: string) =>
  (html.match(/class="xpm-slice-note"[^>]*data-placed=""/g) ?? []).length

afterEach(() => vi.restoreAllMocks())

describe('срез момента', () => {
  it('первый показ: ref окна ещё пуст — подписи ставит окно-родитель слоя и ходят за его прокруткой', () => {
    const frame = document.createElement('section')
    for (const [key, value] of Object.entries({
      scrollLeft: 1500,
      scrollTop: 900,
      clientWidth: 900,
      clientHeight: 600,
    })) {
      Object.defineProperty(frame, key, { configurable: true, value })
    }
    document.body.append(frame)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(18)
    const { container, unmount } = render(
      <SliceLayer
        slice={SLICE}
        zoom={1}
        frame={{ current: null }}
        sheet={{ current: document.createElement('div') }}
        cover={0}
        width={800}
        height={480}
      />,
      { container: frame },
    )

    expect(placed(container.innerHTML)).toBe(2)
    Object.defineProperty(frame, 'scrollLeft', { configurable: true, value: 0 })
    act(() => {
      frame.dispatchEvent(new Event('scroll'))
    })
    expect(placed(container.innerHTML)).toBe(0)
    unmount()
    frame.remove()
  })

  it('столбец знака во всю высоту карты, знаки столбца — в кольце по виду связи, у каждого — подпись связи', async () => {
    const { container } = layer(SLICE)

    expect(container.innerHTML).toContain('aria-hidden="true"')
    expect(container.innerHTML).not.toContain('data-window')
    expect(rings(container.innerHTML)).toEqual(['sel', 'strong', 'weak'])
    // у кольца — краткая строка, чтецу — полная; где краткой хватает, они одинаковые
    expect(screen.getAllByText('одновременно — встреча')).toHaveLength(2)
    expect(screen.getByText('тот же столбец — по порядку')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('тот же столбец — по порядку: «Запись» → «Звонок»')).toHaveClass(
      'sr-only',
    )
    // полная строка — и в подсказке при наведении
    expect(container.innerHTML).toContain(
      'data-tip="тот же столбец — по порядку: «Запись» → «Звонок»"',
    )
    expect(placed(container.innerHTML)).toBe(2)
    await expectNoA11yViolations(container)
  })

  it('подпись не закрывает текст листа и знаки: всё вокруг занято — подписей нет, кольца остаются', () => {
    const sheet = document.createElement('div')
    sheet.innerHTML = '<span>Имя знака</span><button type="button" class="xpm-sign">1</button>'
    const text = new DOMRect(0, 0, 1000, 1000)
    vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue(
      Object.assign([text], { item: (index: number) => [text][index] ?? null }),
    )
    const { container } = layer(SLICE, 1, sheet)

    expect(rings(container.innerHTML)).toEqual(['sel', 'strong', 'weak'])
    expect(placed(container.innerHTML)).toBe(0)
  })

  it('мелко — d на экране меньше 14 px: колец без подписей', () => {
    const { container } = layer(SLICE, 0.4)

    expect(rings(container.innerHTML)).toEqual(['sel', 'strong', 'weak'])
    expect(placed(container.innerHTML)).toBe(0)
  })

  it('окно коридора — краями штрихом и с ярлыком у верха окна', () => {
    const { container } = layer({
      ...SLICE,
      window: true,
      tag: 'фоном: от «Запись создана» до «Пациент пришёл»',
      rings: [{ id: '8', x: 320, y: 64, kind: 'sel', note: '', full: '' }],
    })

    expect(container.innerHTML).toContain('data-window="true"')
    expect(screen.getByText('фоном: от «Запись создана» до «Пациент пришёл»')).toBeInTheDocument()
  })
})
