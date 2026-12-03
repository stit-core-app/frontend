import { addEscape } from '@/shared/lib'
import { isDetailsKey, isMenuKey, isSearchKey } from './keys'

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

describe('меню знака с клавиатуры', () => {
  const key = (init: Partial<Parameters<typeof isMenuKey>[0]> & { key: string }) =>
    isMenuKey({ shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...init })

  it('Shift+F10 и клавиша меню открывают меню знака', () => {
    expect(key({ key: 'F10', shiftKey: true })).toBe(true)
    expect(key({ key: 'ContextMenu' })).toBe(true)
  })

  it.each([
    ['F10 без Shift', { key: 'F10' }],
    ['Ctrl+Shift+F10', { key: 'F10', shiftKey: true, ctrlKey: true }],
    ['Alt+Shift+F10', { key: 'F10', shiftKey: true, altKey: true }],
    ['Cmd+клавиша меню', { key: 'ContextMenu', metaKey: true }],
    ['Shift+F9', { key: 'F9', shiftKey: true }],
  ])('%s — нет', (_, init) => {
    expect(key(init)).toBe(false)
  })
})

describe('клавиша поиска', () => {
  // Окно карты со знаком и полем, рядом — кнопка вне карты.
  function map() {
    const frame = document.createElement('section')
    frame.className = 'xpm-window'
    const sign = document.createElement('button')
    const input = document.createElement('input')
    const outside = document.createElement('button')
    frame.append(sign, input)
    document.body.append(frame, outside)
    const press = (target: Element, init: KeyboardEventInit) => {
      let ours = false
      document.addEventListener(
        'keydown',
        (event) => {
          ours = isSearchKey(event)
        },
        { once: true },
      )
      target.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
      )
      return ours
    }
    return { frame, sign, input, outside, press }
  }

  it('«/» — по месту клавиши, и в русской раскладке; с Shift, Ctrl, Alt, ⌘ и повтором — нет', () => {
    const { frame, sign, press } = map()
    expect(press(sign, { code: 'Slash', key: '/' })).toBe(true)
    expect(press(frame, { code: 'Slash', key: '.' })).toBe(true)
    expect(press(sign, { code: 'Period', key: '/' })).toBe(false)
    expect(press(sign, { code: 'Slash', shiftKey: true })).toBe(false)
    expect(press(sign, { code: 'Slash', ctrlKey: true })).toBe(false)
    expect(press(sign, { code: 'Slash', altKey: true })).toBe(false)
    expect(press(sign, { code: 'Slash', metaKey: true })).toBe(false)
    expect(press(sign, { code: 'Slash', repeat: true })).toBe(false)
  })

  it('только в окне карты: вне карты, в поле, в режиме и после чужого обработчика — не наша', () => {
    const { sign, input, outside, press } = map()
    const slash = { code: 'Slash', key: '/' }
    expect(press(outside, slash)).toBe(false)
    expect(press(input, slash)).toBe(false)

    const close = addEscape('mode', () => undefined)
    expect(press(sign, slash)).toBe(false)
    close()
    // Открытая панель — не помеха: «/» ставит поиск на её место.
    const panel = addEscape('panel', () => undefined)
    expect(press(sign, slash)).toBe(true)
    panel()

    sign.addEventListener('keydown', (event) => event.preventDefault(), { once: true })
    expect(press(sign, slash)).toBe(false)
    expect(press(sign, slash)).toBe(true)
  })
})
