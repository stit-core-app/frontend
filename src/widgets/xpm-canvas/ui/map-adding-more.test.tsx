import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ChangeDraft, ChangeResult } from '@/entities/change'
import type { XpmMap } from '@/entities/xpm-map'
import type { MapSelection } from '../model/selection'
import { event, flow, lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'
import type { SignNotice } from './map-notice'

// Столбцы: 1 — первый (с него этап «Начало»), 2 — второй, 3 — третий, события — правее.
const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Клиника' })],
  stages: [{ id: 'э1', name: 'Начало', from: '1' }],
  nodes: [
    point('1', 'a'),
    point('2', 'b'),
    point('3', 'a', { barriers: [{ text: 'Долго ждать' }] }),
    event('С1', 'a', { name: 'Запись создана' }),
    event('С2', 'b', { name: 'Запись отменена' }),
    event('С3', 'b', { name: 'Пациент пришёл' }),
  ],
  links: [flow('1', '2'), flow('2', '3'), flow('3', 'С1'), flow('С1', 'С2'), flow('С2', 'С3')],
})

const ADDED: ChangeResult = {
  n: 8,
  version: 8,
  items: [{ ref: 'xpm:zone:zapis/z1', op: 'добавление', after: { id: 'z1' } }],
}

type Record = (draft: ChangeDraft) => Promise<ChangeResult | null>

function Harness({
  map,
  start,
  onRecord,
  notice,
}: {
  map: XpmMap
  start: MapSelection | null
  onRecord: Record
  notice: SignNotice | undefined
}) {
  const [selected, setSelected] = useState<MapSelection | null>(start)
  return (
    <>
      <MapCanvas
        name="Карта"
        slug="zapis"
        map={map}
        selected={selected}
        onSelect={setSelected}
        onAdd={() => Promise.resolve(null)}
        onRecord={onRecord}
        notice={notice}
      />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
    </>
  )
}

function setup({
  map = MAP,
  start = null,
  result = ADDED,
  notice,
}: {
  map?: XpmMap
  start?: MapSelection | null
  result?: ChangeResult | null
  notice?: SignNotice
} = {}) {
  const onRecord = vi.fn<Record>(() => Promise.resolve(result))
  render(<Harness map={map} start={start} onRecord={onRecord} notice={notice} />)
  return {
    onRecord,
    user: userEvent.setup(),
    sheet: () => within(screen.getByRole('region', { name: 'Карта' })),
    selection: () => screen.getByRole('status', { name: 'выбор' }),
  }
}

const add = () => screen.getByRole('button', { name: 'Добавить' })
const item = (name: string) => screen.getByRole('menuitem', { name })

beforeEach(() => stubTextSizes())

afterEach(() => vi.restoreAllMocks())

describe('«Добавить»: барьер, этап, серая зона, коридор', () => {
  it('ничего не выбрано — барьер, этап и коридор недоступны, у каждого причина; серая зона доступна', async () => {
    const { user } = setup()

    await user.click(add())

    expect(item('Барьер')).toHaveAttribute('aria-disabled', 'true')
    expect(item('Барьер')).toHaveAccessibleDescription('Сначала выберите точку')
    expect(item('Этап')).toHaveAccessibleDescription('Сначала выберите точку, триггер или событие')
    expect(item('Коридор')).toHaveAccessibleDescription('Сначала выберите событие')
    expect(item('Серая зона')).not.toHaveAttribute('aria-disabled')
    expect(item('Точка')).not.toHaveAttribute('aria-disabled')
  })

  it('выбрана точка, с которой начинается этап: «Этап» недоступен, барьер доступен, коридору нужно событие', async () => {
    const { user } = setup({ start: { kind: 'node', id: '1' } })

    await user.click(add())

    expect(item('Этап')).toHaveAccessibleDescription('С этого столбца уже начинается этап')
    expect(item('Барьер')).not.toHaveAttribute('aria-disabled')
    expect(item('Коридор')).toHaveAccessibleDescription('Сначала выберите событие')
  })

  it('выбрано событие: этап и коридор доступны, барьер — только у точки', async () => {
    const { user } = setup({ start: { kind: 'node', id: 'С1' } })

    await user.click(add())

    expect(item('Этап')).not.toHaveAttribute('aria-disabled')
    expect(item('Коридор')).not.toHaveAttribute('aria-disabled')
    expect(item('Барьер')).toHaveAccessibleDescription('Сначала выберите точку')
  })

  it('на карте нет точек — серая зона недоступна', async () => {
    const { user } = setup({
      map: makeMap({ lanes: [lane('a')], nodes: [event('С1', 'a', { name: 'Пришёл' })] }),
    })

    await user.click(add())

    expect(item('Серая зона')).toHaveAccessibleDescription('Сначала добавьте точку')
  })

  it('барьер: поле «Что мешает» у точки, пустое — ошибка; Enter дописывает барьер в её барьеры, фокус — на точке', async () => {
    const { user, onRecord, sheet, selection } = setup({ start: { kind: 'node', id: '3' } })

    await user.click(add())
    await user.click(item('Барьер'))
    const field = screen.getByRole('textbox', { name: 'Что мешает' })
    expect(field).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(field).toHaveAccessibleDescription('Укажите, что мешает')
    expect(onRecord).not.toHaveBeenCalled()
    await user.type(field, 'Нет окон{Enter}')

    expect(onRecord).toHaveBeenCalledExactlyOnceWith({
      action: 'edit',
      target: { ref: 'xpm:point:zapis/3', field: 'barriers' },
      value: [{ text: 'Долго ждать' }, { text: 'Нет окон' }],
    })
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(sheet().getByRole('button', { name: 'Точка «Точка 3»' })).toHaveFocus(),
    )
    expect(selection()).toHaveTextContent('node 3')
  })

  it('этап: Esc убирает поле, правки нет, фокус — на «Добавить»; Enter — этап с выбранного узла', async () => {
    const { user, onRecord } = setup({ start: { kind: 'node', id: '2' } })

    await user.click(add())
    await user.click(item('Этап'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(add()).toHaveFocus()

    await user.click(add())
    await user.click(item('Этап'))
    await user.keyboard('{Enter}')
    expect(screen.getByRole('textbox', { name: 'Имя этапа' })).toHaveAccessibleDescription(
      'Укажите имя этапа',
    )
    await user.keyboard('Визит{Enter}')

    expect(onRecord).toHaveBeenCalledExactlyOnceWith({
      action: 'add',
      target: { ref: 'xpm:stage:zapis' },
      value: { name: 'Визит', from: '2' },
    })
  })

  it('этап, записанный уходом из поля: фокус остаётся там, куда ушли', async () => {
    const { user, onRecord, selection } = setup({ start: { kind: 'node', id: '2' } })

    await user.click(add())
    await user.click(item('Этап'))
    await user.type(screen.getByRole('textbox', { name: 'Имя этапа' }), 'Визит')
    await user.click(selection())

    expect(onRecord).toHaveBeenCalledOnce()
    expect(add()).not.toHaveFocus()
  })

  it('коридор: выбор события внутри записывает коридор с выбранного события, новый коридор выбран', async () => {
    const { user, onRecord, sheet, selection } = setup({
      start: { kind: 'node', id: 'С1' },
      result: {
        n: 8,
        version: 8,
        items: [{ ref: 'xpm:corridor:zapis/k1', op: 'добавление', after: { id: 'k1' } }],
      },
    })

    await user.click(add())
    await user.click(item('Коридор'))
    const list = screen.getByRole('listbox', { name: 'Событие внутри коридора' })
    const options = within(list).getAllByRole('option')
    expect(options.map(({ textContent }) => textContent)).toEqual([
      'Запись отменена',
      'Пациент пришёл',
    ])
    expect(options[0]).toHaveFocus()
    // Стрелки ходят по событиям внутри карточки: она остаётся.
    await user.keyboard('{ArrowDown}')
    expect(options[1]).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(onRecord).toHaveBeenCalledExactlyOnceWith({
      action: 'add',
      target: { ref: 'xpm:corridor:zapis' },
      value: { from: 'С1', event: 'С3' },
    })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(sheet().getByRole('button', { name: 'Событие «Запись создана»' })).toHaveFocus(),
    )
    await waitFor(() => expect(selection()).toHaveTextContent('corridor k1'))
  })

  it('коридор: других событий нет — строка об этом; Esc убирает карточку, выбор события остаётся', async () => {
    const { user, onRecord, selection } = setup({
      map: makeMap({
        lanes: [lane('a')],
        nodes: [point('1', 'a'), event('С1', 'a', { name: 'Пришёл' })],
        links: [flow('1', 'С1')],
      }),
      start: { kind: 'node', id: 'С1' },
    })

    await user.click(add())
    await user.click(item('Коридор'))
    expect(
      screen.getByText('Других событий на карте нет — сначала добавьте событие'),
    ).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Событие внутри коридора' })).toHaveFocus()
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('group', { name: 'Событие внутри коридора' })).not.toBeInTheDocument()
    expect(add()).toHaveFocus()
    expect(selection()).toHaveTextContent('node С1')
    expect(onRecord).not.toHaveBeenCalled()
  })

  it('коридор: уход фокуса из карточки убирает её без правки', async () => {
    const { user, onRecord, selection } = setup({ start: { kind: 'node', id: 'С1' } })

    await user.click(add())
    await user.click(item('Коридор'))
    await user.click(selection())

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(onRecord).not.toHaveBeenCalled()
  })

  it('серая зона: первая точка, повтор по ней снимает её; последняя левее первой — местами; новая зона выбрана', async () => {
    const { user, onRecord, selection } = setup()

    await user.click(add())
    await user.click(item('Серая зона'))
    expect(
      screen.getByText('Выберите первую точку участка: нажатием или стрелками и Enter'),
    ).toBeInTheDocument()
    // Клиника — одна точка, 2: она и первая.
    await user.keyboard('{ArrowDown}{Enter}')
    expect(
      screen.getByText('Выберите последнюю точку участка: нажатием или стрелками и Enter'),
    ).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(screen.getByText(/^Выберите первую точку участка/)).toBeInTheDocument()
    await user.keyboard('{Enter}{ArrowUp}{ArrowLeft}{Enter}')

    expect(onRecord).toHaveBeenCalledExactlyOnceWith({
      action: 'add',
      target: { ref: 'xpm:zone:zapis' },
      value: { kind: 'серая зона', from: '1', to: '2', lanes: ['a', 'b'] },
    })
    expect(screen.queryByText(/^Выберите последнюю точку участка/)).not.toBeInTheDocument()
    expect(add()).toHaveFocus()
    await waitFor(() => expect(selection()).toHaveTextContent('zone z1'))
  })

  it('серая зона слева направо, которую не записали: не выбрана, сообщение — у первой точки', async () => {
    const { user, onRecord, selection } = setup({
      result: null,
      notice: { text: 'Правку не записали', pending: true, actions: null },
    })

    await user.click(add())
    await user.click(item('Серая зона'))
    await user.keyboard('{ArrowUp}{ArrowLeft}{Enter}{ArrowDown}{Enter}')

    expect(onRecord).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        value: { kind: 'серая зона', from: '1', to: '2', lanes: ['a', 'b'] },
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Правку не записали')
    expect(selection()).toHaveTextContent('нет')
  })

  it('ушли в другое окно — поле барьера ждёт', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    const { user, onRecord, selection } = setup({ start: { kind: 'node', id: '3' } })

    await user.click(add())
    await user.click(item('Барьер'))
    await user.type(screen.getByRole('textbox', { name: 'Что мешает' }), 'Нет окон')
    await user.click(selection())

    expect(screen.getByRole('textbox', { name: 'Что мешает' })).toHaveValue('Нет окон')
    expect(onRecord).not.toHaveBeenCalled()
  })

  it('ушли в другое окно — карточка коридора ждёт', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    const { user, onRecord, selection } = setup({ start: { kind: 'node', id: 'С1' } })

    await user.click(add())
    await user.click(item('Коридор'))
    await user.click(selection())

    expect(screen.getByRole('listbox', { name: 'Событие внутри коридора' })).toBeInTheDocument()
    expect(onRecord).not.toHaveBeenCalled()
  })

  it('Esc в выборе участка выходит из режима: фокус — на «Добавить», правки нет', async () => {
    const { user, onRecord } = setup()

    await user.click(add())
    await user.click(item('Серая зона'))
    await user.keyboard('{Escape}')

    expect(screen.queryByText(/^Выберите первую точку участка/)).not.toBeInTheDocument()
    expect(add()).toHaveFocus()
    expect(onRecord).not.toHaveBeenCalled()
  })
})
