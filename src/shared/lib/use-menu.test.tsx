import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useMenu } from './use-menu'

const ROWS = ['Первая', 'Вторая', 'Третья']

function Harness({ now }: { now?: string }) {
  const { open, boxRef, buttonRef, toggle, close, dismiss, openOnArrow } = useMenu()
  return (
    <>
      <div ref={boxRef}>
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          onClick={toggle}
          onKeyDown={openOnArrow}
        >
          Меню
        </button>
        {open && <p>Пояснение</p>}
        {open &&
          ROWS.map((name) => (
            <button
              key={name}
              type="button"
              tabIndex={-1}
              data-row={name === now ? 'now' : ''}
              onClick={name === 'Третья' ? dismiss : close}
            >
              {name}
            </button>
          ))}
      </div>
      <button type="button">Снаружи</button>
    </>
  )
}

const row = (name: string) => screen.getByRole('button', { name })
const button = () => row('Меню')
const isOpen = () => button().getAttribute('aria-expanded') === 'true'

async function openMenu(now?: string) {
  const user = userEvent.setup()
  render(<Harness {...(now !== undefined && { now })} />)
  await user.click(button())
  expect(isOpen()).toBe(true)
  return user
}

describe('useMenu', () => {
  it('нажатие открывает с фокусом на первой строке, второе — закрывает', async () => {
    const user = await openMenu()
    expect(row('Первая')).toHaveFocus()

    await user.click(button())
    expect(isOpen()).toBe(false)
  })

  it('фокус встаёт на отмеченную строку', async () => {
    await openMenu('Вторая')
    expect(row('Вторая')).toHaveFocus()
  })

  it('стрелки ходят по кругу, Home и End — к краям', async () => {
    const user = await openMenu()

    for (const [key, name] of [
      ['{ArrowDown}', 'Вторая'],
      ['{End}', 'Третья'],
      ['{ArrowDown}', 'Первая'],
      ['{ArrowUp}', 'Третья'],
      ['{ArrowUp}', 'Вторая'],
      ['{Home}', 'Первая'],
    ] as const) {
      await user.keyboard(key)
      expect(row(name)).toHaveFocus()
    }
  })

  it('стрелки и края не прокручивают страницу, остальные клавиши не трогаем', async () => {
    await openMenu()

    expect(fireEvent.keyDown(row('Первая'), { key: 'ArrowDown' })).toBe(false)
    expect(fireEvent.keyDown(row('Вторая'), { key: 'a' })).toBe(true)
    expect(row('Вторая')).toHaveFocus()
    expect(isOpen()).toBe(true)
  })

  it('Esc закрывает и возвращает фокус на кнопку', async () => {
    const user = await openMenu()

    await user.keyboard('{Escape}')

    expect(isOpen()).toBe(false)
    expect(button()).toHaveFocus()
  })

  it('Tab закрывает, шаг браузера остаётся обычным', async () => {
    await openMenu()

    expect(fireEvent.keyDown(row('Первая'), { key: 'Tab' })).toBe(true)

    expect(isOpen()).toBe(false)
  })

  it('нажатие мимо закрывает, внутри — нет', async () => {
    const user = await openMenu()

    await user.click(screen.getByText('Пояснение'))
    expect(isOpen()).toBe(true)

    await user.click(row('Снаружи'))
    expect(isOpen()).toBe(false)
  })

  it('фокус ушёл из меню — закрывается; остался внутри или ушёл из окна — нет', async () => {
    await openMenu()

    fireEvent.focusOut(row('Первая'), { relatedTarget: row('Вторая') })
    fireEvent.focusOut(row('Первая'), { relatedTarget: null })
    expect(isOpen()).toBe(true)

    fireEvent.focusOut(row('Первая'), { relatedTarget: row('Снаружи') })
    expect(isOpen()).toBe(false)
  })

  it('стрелка вниз на кнопке открывает закрытое, другая клавиша — нет', () => {
    render(<Harness />)

    expect(fireEvent.keyDown(button(), { key: 'ArrowUp' })).toBe(true)
    expect(isOpen()).toBe(false)

    expect(fireEvent.keyDown(button(), { key: 'ArrowDown' })).toBe(false)
    expect(isOpen()).toBe(true)
    expect(row('Первая')).toHaveFocus()
  })

  it('close возвращает фокус на кнопку, dismiss — нет', async () => {
    const user = await openMenu()
    await user.click(row('Вторая'))
    expect(isOpen()).toBe(false)
    expect(button()).toHaveFocus()

    await user.click(button())
    await user.click(row('Третья'))
    expect(isOpen()).toBe(false)
    expect(button()).not.toHaveFocus()
  })
})
