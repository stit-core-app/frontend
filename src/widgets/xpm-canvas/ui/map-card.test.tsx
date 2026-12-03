import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { MapSelection } from '../model/selection'
import { lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'
import { cardPlace } from './map-card'

// Запись и Оплата — с уточнением, у Записи ещё и блок; Приём — без них.
const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' })],
  nodes: [
    point('1', 'a', {
      name: 'Запись',
      note: 'с телефона',
      in: ['направление'],
      out: ['время приёма'],
      channels: ['phone'],
    }),
    point('2', 'a', { name: 'Приём' }),
    point('3', 'a', { name: 'Оплата', note: 'в кассе' }),
  ],
  channels: [{ id: 'phone', name: 'Телефон регистратуры' }],
})

function Harness() {
  const [selected, setSelected] = useState<MapSelection | null>(null)
  return (
    <MapCanvas
      name="Карта"
      slug="zapis"
      map={MAP}
      selected={selected}
      onSelect={setSelected}
      withDetails
    />
  )
}

// Без подробностей: карточки есть только в общем виде; раскладка общего вида приходит не сразу.
async function setup({ fake = true, page = false } = {}) {
  if (fake) vi.useFakeTimers()
  const user = userEvent.setup(fake ? { advanceTimers: vi.advanceTimersByTime } : {})
  render(
    page ? (
      <main>
        <Harness />
      </main>
    ) : (
      <Harness />
    ),
  )
  await details()
  const sheet = within(screen.getByRole('region', { name: 'Карта' }))
  expect(sheet.queryByText('с телефона')).not.toBeInTheDocument()
  return { sheet, user, sign: (name: RegExp) => sheet.getByRole('button', { name }) }
}

// Смена вида: раскладка другого вида приходит обещанием — ждём его вместе с React.
async function details() {
  fireEvent.click(screen.getByRole('button', { name: 'Подробности' }))
  await act(async () => {
    await Promise.resolve()
  })
}

const card = () => screen.queryByRole('tooltip')
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => stubTextSizes())

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('карточка знака без подробностей', () => {
  it('навели на знак — через 400 мс карточка: уточнение, каналы полными именами и разделы блока; ушли — гаснет', async () => {
    const { sheet, sign } = await setup()
    fireEvent.pointerMove(sign(/Запись/))
    wait(399)
    expect(card()).toBeNull()
    wait(1)
    expect(card()).toHaveTextContent('Запись')
    expect(card()).toHaveTextContent('с телефона')
    expect(card()).toHaveTextContent('Телефон регистратуры')
    expect(within(card() ?? document.body).getByText('Вход')).toBeInTheDocument()
    expect(within(card() ?? document.body).getByText('время приёма')).toBeInTheDocument()
    expect(sign(/Запись/)).toHaveAttribute('aria-describedby', card()?.id)
    // у знака с карточкой подсказки нет
    expect(sign(/Запись/)).not.toHaveAttribute('data-tip')

    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    wait(399)
    expect(card()).not.toBeNull()
    wait(1)
    expect(card()).toBeNull()
    expect(sign(/Запись/)).not.toHaveAttribute('aria-describedby')
  })

  it('на странице карточка — в основной области: всё содержимое под ориентирами', async () => {
    const { sign } = await setup({ page: true })
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    expect(within(screen.getByRole('main')).getByRole('tooltip')).toHaveTextContent('с телефона')
  })

  it('на карточку переводят указатель — она стоит; ушёл с неё — гаснет', async () => {
    const { sheet, sign } = await setup()
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    fireEvent.pointerEnter(card() ?? document.body)
    wait(500)
    expect(card()).not.toBeNull()
    fireEvent.pointerLeave(card() ?? document.body)
    wait(399)
    expect(card()).not.toBeNull()
    wait(1)
    expect(card()).toBeNull()
  })

  it('окно карты отпускает указатель, когда он уже на карточке, — карточка под ним стоит', async () => {
    const { sheet, sign } = await setup()
    const region = screen.getByRole('region', { name: 'Карта' })
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    wait(200)
    // порядок браузера: вход на карточку React зовёт на выходе указателя из листа, уход с окна карты — следом
    fireEvent.pointerEnter(card() ?? document.body)
    fireEvent.pointerLeave(region)
    wait(1000)
    expect(card()).toHaveTextContent('с телефона')
    fireEvent.pointerLeave(card() ?? document.body)
    wait(399)
    expect(card()).not.toBeNull()
    wait(1)
    expect(card()).toBeNull()
  })

  it('по пути на карточку указатель прошёл над соседним знаком — карточка та же и не гаснет', async () => {
    const { sheet, sign } = await setup()
    const between = sheet.getByRole('list', { name: 'Дорожки' })
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.pointerMove(between)
    wait(100)
    fireEvent.pointerMove(sign(/Оплата/))
    wait(250)
    fireEvent.pointerMove(between)
    wait(40)
    fireEvent.pointerEnter(card() ?? document.body)
    fireEvent.pointerLeave(screen.getByRole('region', { name: 'Карта' }))
    wait(1000)
    expect(card()).toHaveTextContent('с телефона')
    expect(card()).not.toHaveTextContent('в кассе')
  })

  it('указатель вернулся на знак за 400 мс — карточка стоит; остался на соседнем — она гаснет, встаёт его', async () => {
    const { sheet, sign } = await setup()
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    wait(399)
    fireEvent.pointerMove(sheet.getByText('Запись'))
    wait(1000)
    expect(card()).toHaveTextContent('с телефона')

    fireEvent.pointerMove(sign(/Оплата/))
    wait(399)
    expect(card()).toHaveTextContent('с телефона')
    wait(1)
    expect(card()).toHaveTextContent('в кассе')
    expect(sign(/Оплата/)).toHaveAttribute('aria-describedby', card()?.id)
    expect(sign(/Запись/)).not.toHaveAttribute('aria-describedby')
  })

  it('карточку погасили по Esc под указателем — следующая гаснет, когда указатель ушёл со знака', async () => {
    const { sheet, sign } = await setup()
    const between = sheet.getByRole('list', { name: 'Дорожки' })
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.pointerMove(between)
    fireEvent.pointerEnter(card() ?? document.body)
    fireEvent.pointerLeave(screen.getByRole('region', { name: 'Карта' }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(card()).toBeNull()

    fireEvent.pointerMove(sign(/Оплата/))
    wait(400)
    expect(card()).toHaveTextContent('в кассе')
    fireEvent.pointerMove(between)
    wait(400)
    expect(card()).toBeNull()
  })

  it('у знака без уточнения и блока — подсказка, а не карточка; в подробностях карточек нет', async () => {
    const { sign } = await setup()
    expect(sign(/Приём/)).toHaveAttribute('data-tip')
    fireEvent.pointerMove(sign(/Приём/))
    wait(400)
    expect(card()).toBeNull()

    await details()
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    expect(card()).toBeNull()
  })

  it('Esc и нажатие гасят карточку; после нажатия на том же знаке она не встаёт, пока указатель с него не ушёл', async () => {
    const { sheet, sign } = await setup()
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.keyDown(sign(/Запись/), { key: 'Escape' })
    expect(card()).toBeNull()

    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.pointerDown(sign(/Запись/))
    expect(card()).toBeNull()
    // подпись того же знака — тот же знак
    fireEvent.pointerMove(sheet.getByText('Запись'))
    wait(400)
    expect(card()).toBeNull()
    // знак выбрали и сняли выбор, указатель с него не уходил
    fireEvent.click(sign(/Запись/))
    fireEvent.click(sign(/Запись/))
    fireEvent.pointerMove(sheet.getByText('Запись'))
    wait(400)
    expect(card()).toBeNull()
    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    expect(card()).not.toBeNull()
  })

  it('прокрутка и колесо окна гасят карточку; выбранный знак карточки не даёт: о нём говорит панель', async () => {
    const { sheet, sign } = await setup()
    const region = screen.getByRole('region', { name: 'Карта' })
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    fireEvent.scroll(region)
    expect(card()).toBeNull()
    // под указателем поехала карта: сдвиг указателя над тем же знаком — снова карточка
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    expect(card()).not.toBeNull()
    fireEvent.wheel(region)
    expect(card()).toBeNull()

    // карту тянут — карточки нет; отпустили — сдвиг указателя над знаком её даёт
    region.setAttribute('data-panning', '')
    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    expect(card()).toBeNull()
    region.removeAttribute('data-panning')
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    expect(card()).not.toBeNull()

    fireEvent.click(sign(/Запись/))
    fireEvent.pointerMove(sheet.getByRole('list', { name: 'Дорожки' }))
    fireEvent.pointerMove(sign(/Запись/))
    wait(400)
    expect(card()).toBeNull()
  })

  it('с клавиатуры: пришли на знак — карточка; ушли — гаснет', async () => {
    const { sign, user } = await setup({ fake: false })
    // первая остановка Tab на карте — первый знак первой дорожки
    await user.tab()
    expect(sign(/Запись/)).toHaveFocus()
    expect(await screen.findByRole('tooltip', {}, { timeout: 2000 })).toHaveTextContent('Запись')
    await user.keyboard('{ArrowRight}')
    expect(card()).toBeNull()
  })
})

describe('место карточки', () => {
  const area = { left: 0, top: 0, right: 1000, bottom: 600 }
  const size = { width: 200, height: 100 }
  const box = (left: number, top: number) => ({ left, top, right: left + 60, bottom: top + 40 })

  it('справа от знака с подписью; справа нет места — слева; по бокам нет — под ним, потом над ним', () => {
    expect(cardPlace(box(100, 100), size, area)).toEqual({ x: 172, y: 100, height: null })
    expect(cardPlace(box(800, 100), size, area)).toEqual({ x: 588, y: 100, height: null })
    const wide = { width: 960, height: 100 }
    expect(cardPlace(box(400, 100), wide, area)).toEqual({ x: 40, y: 152, height: null })
    expect(cardPlace(box(400, 480), wide, area)).toEqual({ x: 40, y: 368, height: null })
  })

  it('нигде целиком — там, где выше место, с прокруткой внутри', () => {
    const tall = { width: 960, height: 500 }
    expect(cardPlace(box(400, 100), tall, area)).toEqual({ x: 40, y: 152, height: 448 })
    expect(cardPlace(box(400, 400), tall, area)).toEqual({ x: 40, y: 0, height: 388 })
  })
})
