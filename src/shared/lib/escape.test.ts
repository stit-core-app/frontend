import { act, renderHook } from '@testing-library/react'
import { addEscape, escapeOpen, escapesBefore, useEscape } from './escape'

const press = (target: Element = document.body) => {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

const button = (name: string) => {
  const node = document.createElement('button')
  node.textContent = name
  document.body.append(node)
  return node
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('Esc по шагам', () => {
  it('закрывает самый ранний шаг порядка, из равных — открытый последним; закрытый шаг уходит', () => {
    const closed: string[] = []
    const screen = addEscape('screen', () => closed.push('только карта'))
    const offs = [
      addEscape('selection', () => closed.push('выбор')),
      addEscape('panel', () => closed.push('панель 1')),
      addEscape('mode', () => closed.push('режим')),
      addEscape('panel', () => closed.push('панель 2')),
    ]
    expect(escapesBefore('selection')).toBe(true)
    expect(escapesBefore('mode')).toBe(false)
    expect(escapeOpen()).toBe(true)

    expect(press().defaultPrevented).toBe(true)
    offs[2]?.()
    press()
    offs[3]?.()
    press()
    offs[1]?.()
    expect(escapesBefore('selection')).toBe(false)
    press()
    expect(closed).toEqual(['режим', 'панель 2', 'панель 1', 'выбор'])

    // «Только карта» — последним, когда на карте закрывать уже нечего.
    offs[0]?.()
    press()
    expect(closed.at(-1)).toBe('только карта')
    screen()
    expect(escapeOpen()).toBe(false)

    expect(press().defaultPrevented).toBe(false)
    expect(closed).toHaveLength(5)
  })

  it('окно закрывается раньше карточки и панели под ним, а меню в окне — раньше окна', () => {
    const closed: string[] = []
    const offs = [
      addEscape('panel', () => closed.push('панель')),
      addEscape('card', () => closed.push('карточка')),
      addEscape('modal', () => closed.push('окно')),
      addEscape('menu', () => closed.push('меню')),
    ]
    press()
    offs[3]?.()
    press()
    offs[2]?.()
    press()
    expect(closed).toEqual(['меню', 'окно', 'карточка'])
    for (const off of offs) off?.()
  })

  it('Esc, который забрал элемент в фокусе, и Esc набора текста шаг не закрывают', () => {
    const close = vi.fn()
    const off = addEscape('panel', close)
    const field = button('Поле')
    field.addEventListener('keydown', (event) => event.preventDefault())
    press(field)

    const composing = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      isComposing: true,
    })
    document.body.dispatchEvent(composing)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(close).not.toHaveBeenCalled()
    off()
  })

  it('фокус, оставшийся ни на чём, возвращается к тому, с чего шаг открылся; занятый — не трогает', async () => {
    const opener = button('Открыть')
    opener.focus()
    const inside = button('Внутри')
    const off = addEscape('panel', () => inside.remove())
    inside.focus()
    press(inside)
    await act(() => Promise.resolve())
    expect(opener).toHaveFocus()
    off()

    const other = button('Другая')
    const next = addEscape('panel', () => other.focus())
    button('Ещё одна').focus()
    press()
    await act(() => Promise.resolve())
    expect(other).toHaveFocus()
    next()
  })

  it('хук: шаг открыт, пока active, и зовёт свежий обработчик', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender, unmount } = renderHook(
      ({ close, active }) => useEscape('mode', close, active),
      { initialProps: { close: first, active: false } },
    )
    press()
    expect(first).not.toHaveBeenCalled()

    rerender({ close: second, active: true })
    expect(escapesBefore('panel')).toBe(true)
    press()
    expect(second).toHaveBeenCalledOnce()
    expect(first).not.toHaveBeenCalled()

    unmount()
    expect(escapesBefore('panel')).toBe(false)
  })
})
