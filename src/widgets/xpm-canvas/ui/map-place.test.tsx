import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { NewKind } from '@/features/xpm-add-element'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { need } from '../lib/access'
import { layoutMap } from '../lib/layout'
import { buildModel } from '../lib/model'
import { type Cell, freeCells } from '../lib/place'
import { flow, lane, makeMap, point, sizeOf } from '../testing'
import { NewNodeField, PlaceLayer } from './map-place'
import { WindowCover } from './window-cover'

// Две точки в верхней дорожке, средняя и нижняя пусты: середина листа — в средней.
const MAP = makeMap({
  lanes: [lane('a'), lane('b'), lane('c')],
  nodes: [point('1', 'a'), point('2', 'a')],
  links: [flow('1', '2')],
})
const LAYOUT = layoutMap(MAP, (key) => sizeOf(key))
const CELLS = freeCells(buildModel(MAP), LAYOUT)
const LABEL = 'Выберите место нового элемента: нажатием или стрелками и Enter'

afterEach(() => vi.restoreAllMocks())

function Place({
  onPick,
  onCancel,
  cover = 0,
}: {
  onPick: (cell: Cell) => void
  onCancel: () => void
  cover?: number
}) {
  const [cell, setCell] = useState<Cell | null>(null)
  const [byKey, setByKey] = useState(false)
  return (
    <WindowCover value={cover}>
      <PlaceLayer
        cells={CELLS}
        layout={LAYOUT}
        cell={cell}
        byKey={byKey}
        label={LABEL}
        onCell={(next, key) => {
          setCell(next)
          setByKey(key)
        }}
        onPick={onPick}
        onCancel={onCancel}
      />
      <output aria-label="место">
        {cell ? `${cell.lane}${cell.column}${byKey ? ' клавишами' : ''}` : 'нет'}
      </output>
    </WindowCover>
  )
}

function setupPlace() {
  const onPick = vi.fn()
  const onCancel = vi.fn()
  const outside = vi.fn()
  const view = render(
    <section aria-label="окно">
      <Place onPick={onPick} onCancel={onCancel} />
    </section>,
  )
  // Окно карты слушает клавиши само, выше слоя: Esc режима до него доходить не должен.
  screen.getByRole('region', { name: 'окно' }).addEventListener('keydown', outside)
  return { ...view, onPick, onCancel, outside, user: userEvent.setup() }
}

const place = () => screen.getByRole('button', { name: LABEL })
const spot = () => screen.getByRole('status', { name: 'место' }).textContent
// Рамка места ролей не имеет: где она и какая, видно по разметке.
const frameOf = ({ x, y }: Cell) =>
  `class="xpm-cell" style="left: ${(x - 0.5) * 32}px; top: ${(y - 0.5) * 32}px;"`
const cellNamed = (name: string) =>
  need(CELLS.find((cell) => `${cell.lane}${cell.column}` === name))

describe('выбор места', () => {
  it('кнопка во весь лист в фокусе, место сразу — у середины листа', async () => {
    const { container } = setupPlace()

    expect(place()).toHaveFocus()
    expect(spot()).toMatch(/^b\d$/)
    await expectNoA11yViolations(container)
  })

  it('стрелки ведут место по свободным столбцам и дорожкам, Enter выбирает его', async () => {
    const { user, onPick } = setupPlace()

    await user.keyboard('{ArrowUp}')
    expect(spot()).toBe('a2 клавишами')
    await user.keyboard('{ArrowUp}{ArrowRight}')
    expect(spot()).toBe('a2 клавишами')
    await user.keyboard('{ArrowDown}')
    expect(spot()).toBe('b2 клавишами')
    await user.keyboard('{ArrowLeft}{ArrowLeft}{Enter}')

    expect(spot()).toBe('b0 клавишами')
    expect(onPick).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ lane: 'b', column: 0 }),
    )
  })

  it('рамка стоит на месте: под указателем — рамка наведения, выбранное стрелками — кольцо фокуса', async () => {
    const { user, container } = setupPlace()
    expect(container.innerHTML).not.toContain('data-key')

    await user.keyboard('{ArrowUp}')

    expect(container.innerHTML).toContain(frameOf(cellNamed('a2')))
    expect(container.innerHTML).toContain('data-key=""')
  })

  it('стрелки с Shift двигают карту, а не место', async () => {
    const { user } = setupPlace()
    const start = spot()

    await user.keyboard('{Shift>}{ArrowUp}{ArrowRight}{/Shift}')

    expect(spot()).toBe(start)
  })

  it('первое место — у середины видимой части окна: панель справа закрывает его край', () => {
    // Окно 1000 × 500, лист в нём — по 40 px на d от левого верхнего угла окна.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.matches('.xpm-window')) return new DOMRect(0, 0, 1000, 500)
      return new DOMRect(0, 0, LAYOUT.width * 40, LAYOUT.height * 40)
    })
    const inWindow = (cover: number) =>
      render(
        <section className="xpm-window">
          <Place onPick={vi.fn()} onCancel={vi.fn()} cover={cover} />
        </section>,
      )

    const view = inWindow(0)
    expect(spot()).toBe('b1')
    view.unmount()

    inWindow(600)
    expect(spot()).toBe('b0')
  })

  it('указатель ставит место под собой, нажатие выбирает место под указателем', () => {
    const { onPick } = setupPlace()
    // В happy-dom нет раскладки: рамка кнопки — сам лист, по 10 px на d.
    vi.spyOn(place(), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, LAYOUT.width * 10, LAYOUT.height * 10),
    )
    const band = need(LAYOUT.lanes[2])
    const y = (band.top + 0.2) * 10

    fireEvent.pointerMove(place(), { clientX: 0, clientY: y, pointerType: 'mouse' })
    expect(spot()).toBe('c0')
    fireEvent.click(place(), { clientX: 0, clientY: y, detail: 1 })

    expect(onPick).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ lane: 'c', column: 0 }),
    )
  })

  it('выбранное стрелками указатель забирает, даже не сдвинув место; касание места не двигает', async () => {
    const { user } = setupPlace()
    vi.spyOn(place(), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, LAYOUT.width * 10, LAYOUT.height * 10),
    )
    const y = (need(LAYOUT.lanes[0]).top + 0.2) * 10
    await user.keyboard('{ArrowUp}')

    fireEvent.pointerMove(place(), { clientX: 0, clientY: y, pointerType: 'touch' })
    expect(spot()).toBe('a2 клавишами')
    fireEvent.pointerMove(place(), { clientX: 0, clientY: y, pointerType: 'mouse' })
    expect(spot()).toBe('a2')
  })

  it('Esc выходит из режима, окну карты клавиша не достаётся', async () => {
    const { user, onCancel, onPick, outside } = setupPlace()

    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onPick).not.toHaveBeenCalled()
    expect(outside).not.toHaveBeenCalled()
  })
})

function setupField(kind: NewKind = 'point') {
  const onSave = vi.fn()
  const onDrop = vi.fn()
  const outsideKey = vi.fn()
  const outsideClick = vi.fn()
  const view = render(
    <>
      <section aria-label="окно">
        <NewNodeField kind={kind} cell={need(CELLS[0])} onSave={onSave} onDrop={onDrop} />
      </section>
      <button type="button">в сторону</button>
    </>,
  )
  // Окно карты слушает клавиши и нажатия само: нажатие — ещё на погружении, раньше поля.
  const frame = screen.getByRole('region', { name: 'окно' })
  frame.addEventListener('keydown', outsideKey)
  frame.addEventListener('click', outsideClick, { capture: true })
  return { ...view, onSave, onDrop, outsideKey, outsideClick, user: userEvent.setup() }
}

const away = () => screen.getByRole('button', { name: 'в сторону' })

describe('имя нового элемента', () => {
  it.each([
    ['point', 'Имя точки', 'Укажите имя точки'],
    ['trigger', 'Вопрос триггера', 'Укажите вопрос триггера'],
    ['event', 'Что произошло', 'Укажите, что произошло'],
  ] as const)(
    '%s: поле «%s» в фокусе; Enter без имени — ошибка «%s»',
    async (kind, label, error) => {
      const { user, onSave, onDrop, container } = setupField(kind)
      const field = screen.getByRole('textbox', { name: label })

      expect(field).toHaveFocus()
      await user.keyboard('   {Enter}')

      expect(screen.getByText(error)).toBeInTheDocument()
      expect(field).toHaveAttribute('aria-invalid', 'true')
      expect(onSave).not.toHaveBeenCalled()
      expect(onDrop).not.toHaveBeenCalled()
      await expectNoA11yViolations(container)
    },
  )

  it('ошибка уходит, как только имя начали вводить', async () => {
    const { user } = setupField()

    await user.keyboard('{Enter}З')

    expect(screen.queryByText('Укажите имя точки')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Имя точки' })).toHaveAttribute(
      'aria-invalid',
      'false',
    )
  })

  it('Enter записывает имя без пробелов по краям; поле закрывается один раз', async () => {
    const { user, onSave, onDrop } = setupField()

    await user.keyboard('  Звонок  {Enter}')
    await user.click(away())

    expect(onSave).toHaveBeenCalledExactlyOnceWith('Звонок', false)
    expect(onDrop).not.toHaveBeenCalled()
  })

  it('Esc убирает новый элемент, даже с введённым именем', async () => {
    const { user, onSave, onDrop } = setupField()

    await user.keyboard('Звонок{Escape}')
    await user.click(away())

    expect(onDrop).toHaveBeenCalledExactlyOnceWith(false)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('ушли из поля: с именем — запись без переноса фокуса, пустое — нового элемента нет', async () => {
    const filled = setupField()
    await filled.user.keyboard('Звонок')
    await filled.user.click(away())
    expect(filled.onSave).toHaveBeenCalledExactlyOnceWith('Звонок', true)
    filled.unmount()

    const empty = setupField()
    await empty.user.click(away())
    expect(empty.onDrop).toHaveBeenCalledExactlyOnceWith(true)
    expect(empty.onSave).not.toHaveBeenCalled()
  })

  it('ушли в другое окно — поле ждёт', async () => {
    const { user, onSave, onDrop } = setupField()
    await user.keyboard('Звонок')
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)

    screen.getByRole('textbox', { name: 'Имя точки' }).blur()

    expect(onSave).not.toHaveBeenCalled()
    expect(onDrop).not.toHaveBeenCalled()
  })

  it('клавиши и нажатия в поле окну карты не достаются', async () => {
    const { user, outsideKey, outsideClick } = setupField()

    await user.click(screen.getByRole('textbox', { name: 'Имя точки' }))
    await user.keyboard('+0')

    expect(screen.getByRole('textbox', { name: 'Имя точки' })).toHaveValue('+0')
    expect(outsideKey).not.toHaveBeenCalled()
    expect(outsideClick).not.toHaveBeenCalled()
  })
})
