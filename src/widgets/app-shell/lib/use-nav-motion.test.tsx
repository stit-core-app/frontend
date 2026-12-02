import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { useShellStore } from '../model/store'
import { useNavMotion } from './use-nav-motion'

// Панель с длительностью движения из стиля: в happy-dom переходов нет, конец движения тест присылает сам.
function Panel({ duration }: { duration: string }) {
  const panel = useRef<HTMLElement>(null)
  const { wide, laid, moving } = useNavMotion(panel)
  const word = (on: boolean) => (on ? 'широкая' : 'полоска')
  return (
    <nav ref={panel} aria-label="Разделы" style={{ transitionDuration: duration }}>
      <button type="button">Пункт панели</button>
      <output>{`${word(wide)} · ${word(laid)} · ${moving ? 'едет' : 'стоит'}`}</output>
    </nav>
  )
}

const state = () => screen.getByRole('status').textContent
const toggle = () => act(() => useShellStore.getState().toggleNav())

function finished(type: 'transitionend' | 'transitioncancel', propertyName: string) {
  const event = new Event(type, { bubbles: true })
  Object.defineProperty(event, 'propertyName', { value: propertyName })
  return event
}

beforeEach(() => {
  useShellStore.setState({ navWide: false })
})

describe('движение левой панели', () => {
  it('без движения — длительность 0, reduced-motion — подписи встают и уходят сразу', () => {
    render(<Panel duration="0s" />)
    expect(state()).toBe('полоска · полоска · стоит')

    toggle()
    expect(state()).toBe('широкая · широкая · стоит')
  })

  it('панель едет — подписи ждут конца её ширины; конец движения пункта или цвета панели не в счёт', () => {
    render(<Panel duration="0.2s" />)
    toggle()
    expect(state()).toBe('широкая · полоска · едет')

    fireEvent(
      screen.getByRole('button', { name: 'Пункт панели' }),
      finished('transitionend', 'width'),
    )
    fireEvent(
      screen.getByRole('navigation', { name: 'Разделы' }),
      finished('transitionend', 'background-color'),
    )
    expect(state()).toBe('широкая · полоска · едет')

    fireEvent(
      screen.getByRole('navigation', { name: 'Разделы' }),
      finished('transitionend', 'width'),
    )
    expect(state()).toBe('широкая · широкая · стоит')
  })

  it('свернуть — так же; оборванное движение панели тоже ставит конец', () => {
    useShellStore.setState({ navWide: true })
    render(<Panel duration="0.2s" />)
    toggle()
    expect(state()).toBe('полоска · широкая · едет')

    fireEvent(
      screen.getByRole('navigation', { name: 'Разделы' }),
      finished('transitioncancel', 'width'),
    )
    expect(state()).toBe('полоска · полоска · стоит')
  })

  it('передумал на ходу — панель возвращается, подписи на месте', () => {
    render(<Panel duration="0.2s" />)
    toggle()
    toggle()
    expect(state()).toBe('полоска · полоска · стоит')
  })
})
