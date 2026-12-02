import { addEscape } from '@/shared/lib'
import { isDetailsKey } from './keys'

// Холст с кнопкой и полем: что решила проверка о нажатии на элементе.
function canvas() {
  const scope = document.createElement('div')
  const button = document.createElement('button')
  const input = document.createElement('input')
  const area = document.createElement('textarea')
  scope.append(button, input, area)
  document.body.append(scope)
  const press = (target: Element, init: KeyboardEventInit) => {
    let ours = false
    scope.addEventListener(
      'keydown',
      (event) => {
        ours = isDetailsKey(event, scope)
      },
      { once: true },
    )
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
    return ours
  }
  return { scope, button, input, area, press }
}

afterEach(() => document.body.replaceChildren())

describe('клавиши «Подробностей»', () => {
  it('Ctrl+Q и Alt+Q — по месту клавиши, в любой раскладке; с Shift, ⌘ или обоими сразу — нет', () => {
    const { button, press } = canvas()

    expect(press(button, { code: 'KeyQ', key: 'q', ctrlKey: true })).toBe(true)
    expect(press(button, { code: 'KeyQ', key: 'й', altKey: true })).toBe(true)
    expect(press(button, { code: 'KeyQ', key: 'q' })).toBe(false)
    expect(press(button, { code: 'KeyQ', ctrlKey: true, altKey: true })).toBe(false)
    expect(press(button, { code: 'KeyQ', ctrlKey: true, shiftKey: true })).toBe(false)
    expect(press(button, { code: 'KeyQ', altKey: true, metaKey: true })).toBe(false)
    expect(press(button, { code: 'KeyW', key: 'q', ctrlKey: true })).toBe(false)
  })

  it('в поле ввода, в открытом меню, в режиме правки и после чужого обработчика клавиша не наша', () => {
    const { scope, button, input, area, press } = canvas()
    const chord = { code: 'KeyQ', ctrlKey: true }

    expect(press(input, chord)).toBe(false)
    expect(press(area, chord)).toBe(false)

    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    scope.append(menu)
    expect(press(button, chord)).toBe(false)
    menu.remove()

    const close = addEscape('mode', () => undefined)
    expect(press(button, chord)).toBe(false)
    close()

    button.addEventListener('keydown', (event) => event.preventDefault(), { once: true })
    expect(press(button, chord)).toBe(false)
    expect(press(button, chord)).toBe(true)
  })
})
