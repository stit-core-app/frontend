import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { nextNodeId, type XpmMap } from '@/entities/xpm-map'
import type { NewNode } from '@/features/xpm-add-element'
import type { MapSelection } from '../model/selection'
import { flow, lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'
import type { SignNotice } from './map-notice'

const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Сеть клиник' })],
  nodes: [point('1', 'a'), point('2', 'a')],
  links: [flow('1', '2')],
})

// Страница вокруг холста: держит выбор и карту; новый узел ложится на карту с номером, как у сервера.
function Harness({
  onAdd,
  notice,
  start,
}: {
  onAdd: (node: NewNode) => void
  notice: SignNotice | undefined
  start: MapSelection | null
}) {
  const [map, setMap] = useState<XpmMap>(MAP)
  const [selected, setSelected] = useState<MapSelection | null>(start)
  return (
    <>
      <MapCanvas
        name="Карта"
        slug="zapis"
        map={map}
        selected={selected}
        onSelect={setSelected}
        onAdd={(node) => {
          onAdd(node)
          const id = nextNodeId(map.nodes, node.type)
          setMap((now) => ({ ...now, nodes: [...now.nodes, { ...node, id }] }))
          return Promise.resolve(id)
        }}
        notice={notice}
      />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
      <button type="button">в сторону</button>
    </>
  )
}

function setup({
  start = null,
  notice,
}: {
  start?: MapSelection | null
  notice?: SignNotice
} = {}) {
  const onAdd = vi.fn<(node: NewNode) => void>()
  render(<Harness onAdd={onAdd} notice={notice} start={start} />)
  return {
    onAdd,
    user: userEvent.setup(),
    sheet: () => within(screen.getByRole('region', { name: 'Карта' })),
    selection: () => screen.getByRole('status', { name: 'выбор' }),
  }
}

const add = () => screen.getByRole('button', { name: 'Добавить' })

beforeEach(() => stubTextSizes())

afterEach(() => vi.restoreAllMocks())

describe('добавление на холсте', () => {
  it('без записи нового узла «Добавить» нет — карта только для чтения', () => {
    render(<MapCanvas name="Карта" slug="zapis" map={MAP} selected={null} onSelect={vi.fn()} />)

    expect(screen.queryByRole('button', { name: 'Добавить' })).not.toBeInTheDocument()
  })

  it('рядом с выбранной точкой: следующий столбец её дорожки, после записи фокус на новом знаке', async () => {
    const { user, onAdd, sheet, selection } = setup({ start: { kind: 'node', id: '2' } })

    await user.click(add())
    await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
    await user.type(screen.getByRole('textbox', { name: 'Имя точки' }), 'Звонок{Enter}')

    expect(onAdd).toHaveBeenCalledExactlyOnceWith({
      type: 'point',
      lane: 'a',
      at: 2,
      name: 'Звонок',
    })
    await waitFor(() =>
      expect(sheet().getByRole('button', { name: 'Точка «Звонок»' })).toHaveFocus(),
    )
    expect(selection()).toHaveTextContent('node 2')
  })

  it('событие на выбранном месте: после записи оно выбрано', async () => {
    const { user, onAdd, selection } = setup()

    await user.click(add())
    await user.click(screen.getByRole('menuitem', { name: 'Событие' }))
    await user.keyboard('{ArrowDown}{ArrowLeft}{ArrowLeft}{ArrowLeft}{Enter}')
    await user.type(screen.getByRole('textbox', { name: 'Что произошло' }), 'Звонок{Enter}')

    expect(onAdd).toHaveBeenCalledExactlyOnceWith({
      type: 'event',
      lane: 'b',
      at: 0,
      name: 'Звонок',
    })
    await waitFor(() => expect(selection()).toHaveTextContent('node С1'))
  })

  it('ушли из поля: с именем — запись, триггер выбран, фокус остаётся, где нажали; пустое — нового узла нет', async () => {
    const { user, onAdd, sheet, selection } = setup({ start: { kind: 'node', id: '2' } })
    const away = screen.getByRole('button', { name: 'в сторону' })

    await user.click(add())
    await user.click(screen.getByRole('menuitem', { name: 'Триггер' }))
    await user.click(away)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(away).toHaveFocus()
    expect(onAdd).not.toHaveBeenCalled()

    await user.click(add())
    await user.click(screen.getByRole('menuitem', { name: 'Триггер' }))
    await user.type(screen.getByRole('textbox', { name: 'Вопрос триггера' }), 'Есть время?')
    await user.click(away)

    expect(onAdd).toHaveBeenCalledOnce()
    expect(
      await sheet().findByRole('button', { name: 'Триггер «Есть время?»' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(selection()).toHaveTextContent('node Т1'))
    expect(away).toHaveFocus()
  })

  it('ушли из пустого поля туда, где фокуса нет, — фокус на «Добавить» не прыгает', async () => {
    const { user, selection } = setup({ start: { kind: 'node', id: '2' } })

    await user.click(add())
    await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
    expect(screen.getByRole('textbox', { name: 'Имя точки' })).toHaveFocus()
    await user.click(selection())

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(add()).not.toHaveFocus()
  })

  it('точка, записанная уходом из поля, не выбрана и фокус не берёт', async () => {
    const { user, onAdd, sheet, selection } = setup({ start: { kind: 'node', id: '2' } })
    const away = screen.getByRole('button', { name: 'в сторону' })

    await user.click(add())
    await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
    await user.type(screen.getByRole('textbox', { name: 'Имя точки' }), 'Звонок')
    await user.click(away)

    expect(onAdd).toHaveBeenCalledOnce()
    expect(await sheet().findByRole('button', { name: 'Точка «Звонок»' })).toBeInTheDocument()
    expect(selection()).toHaveTextContent('node 2')
    expect(away).toHaveFocus()
  })

  it('сообщение страницы — у знака нового узла', async () => {
    const { user } = setup({
      start: { kind: 'node', id: '2' },
      notice: { text: 'Правку не записали', pending: true, actions: null },
    })
    expect(screen.queryByText('Правку не записали')).not.toBeInTheDocument()

    await user.click(add())
    await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
    await user.type(screen.getByRole('textbox', { name: 'Имя точки' }), 'Звонок{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('Правку не записали')
    expect(screen.getByText('Не записано')).toBeInTheDocument()
  })
})
