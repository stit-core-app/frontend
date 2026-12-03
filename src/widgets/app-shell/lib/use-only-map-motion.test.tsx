import { act, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { setOnlyMap, settleOnlyMap, useOnlyMapStep } from '@/shared/lib'
import { useOnlyMapMotion } from './use-only-map-motion'

interface Played {
  part: string
  keyframes: PropertyIndexedKeyframes
  options: KeyframeAnimationOptions
  animation: { cancel: () => void; reverse: () => void; onfinish: (() => void) | null }
}

let played: Played[] = []

// В happy-dom нет Web Animations: движение пишется в список, конец его тест зовёт сам.
function animate(
  this: Element,
  keyframes: PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
) {
  const animation = { cancel: vi.fn(), reverse: vi.fn(), onfinish: null }
  played.push({ part: this.tagName.toLowerCase(), keyframes, options, animation })
  return animation
}

beforeEach(() => {
  played = []
  Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true })
})

afterEach(() => {
  act(() => {
    setOnlyMap(false)
    settleOnlyMap()
  })
  Reflect.deleteProperty(Element.prototype, 'animate')
})

// Оболочка в миниатюре: шапка и разделы, лист; длительности — токенами на корне, как в теме.
function Shell({ motion }: { motion: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  useOnlyMapMotion({ root, sheet })
  const step = useOnlyMapStep()
  return (
    <div
      ref={(node) => {
        root.current = node
        if (!node || !motion) return
        node.style.setProperty('--motion-transition-screenEnter', '280ms ease-in')
        node.style.setProperty('--motion-transition-screenExit', '240ms ease-out')
        node.style.setProperty('--radius-sheet', '12px')
      }}
    >
      <div data-chrome="">
        <header>Шапка</header>
        <nav>Разделы</nav>
      </div>
      <section ref={sheet}>{step}</section>
    </div>
  )
}

describe('движение «Только карта»', () => {
  it('лист раскрывается из своей клетки во всё окно, шапка и разделы гаснут к середине; конец — шаг «on»', () => {
    render(<Shell motion />)

    act(() => setOnlyMap(true))
    const [grow, ...fade] = played
    expect(grow?.part).toBe('section')
    expect(grow?.keyframes.clipPath).toEqual([
      'inset(0px 0px 0px 0px round 12px 0px 0px 0px)',
      'inset(0px 0px 0px 0px round 0px 0px 0px 0px)',
    ])
    expect(grow?.options).toMatchObject({ duration: 280, easing: 'ease-in' })
    expect(
      fade.map(({ part, keyframes, options }) => [part, keyframes.opacity, options.duration]),
    ).toEqual([
      ['header', [1, 0], 140],
      ['nav', [1, 0], 140],
    ])
    expect(screen.getByText('in')).toBeInTheDocument()

    act(() => grow?.animation.onfinish?.())
    expect(screen.getByText('on')).toBeInTheDocument()
    expect(grow?.animation.cancel).toHaveBeenCalledOnce()

    act(() => setOnlyMap(false))
    const back = played.at(-3)
    expect(back?.keyframes.clipPath).toEqual([
      'inset(0px 0px 0px 0px round 0px 0px 0px 0px)',
      'inset(0px 0px 0px 0px round 12px 0px 0px 0px)',
    ])
    expect(back?.options).toMatchObject({ duration: 240, easing: 'ease-out' })
    expect(played.at(-1)?.options).toMatchObject({ delay: 120, duration: 120 })
    act(() => back?.animation.onfinish?.())
    expect(screen.getByText('off')).toBeInTheDocument()
  })

  it('нажали посреди движения — то же движение идёт обратно, нового нет', () => {
    render(<Shell motion />)
    act(() => setOnlyMap(true))
    const count = played.length
    act(() => setOnlyMap(false))
    expect(played).toHaveLength(count)
    for (const { animation } of played) expect(animation.reverse).toHaveBeenCalledOnce()
  })

  it('без движения — сразу: шаг «on» и обратно «off», анимаций нет', () => {
    render(<Shell motion={false} />)
    act(() => setOnlyMap(true))
    expect(screen.getByText('on')).toBeInTheDocument()
    act(() => setOnlyMap(false))
    expect(screen.getByText('off')).toBeInTheDocument()
    expect(played).toEqual([])
  })
})
