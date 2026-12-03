import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import { renderApp } from '@/app/testing'
import { useSaveStatus } from '@/entities/change'
import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

// Пациент — две точки по току, клиника — одна точка без линий.
const CONTENT = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'a', name: 'Пациент', kind: 'актор' },
    { id: 'b', name: 'Клиника', kind: 'агент' },
  ],
  nodes: [
    { id: '1', type: 'point', lane: 'a', name: 'Выбор' },
    { id: '2', type: 'point', lane: 'a', name: 'Запись' },
    { id: '3', type: 'point', lane: 'b', name: 'Звонок' },
  ],
  links: [{ from: '1', to: '2', type: 'ток' }],
}

const WrittenSchema = z.object({
  nodes: z.array(z.looseObject({ id: z.string() })),
  zones: z.array(z.looseObject({ id: z.string() })).optional(),
})
// Карта, которую записал сервер.
const written = () =>
  WrittenSchema.parse(
    JSON.parse(db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })?.content ?? ''),
  )

beforeEach(() => {
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: { content: JSON.stringify(CONTENT) },
  })
})

afterEach(() => act(() => useSaveStatus.getState().setStatus({ kind: 'idle' })))

async function open(path = CLINIC) {
  const user = userEvent.setup()
  const { router } = renderApp(path)
  await screen.findByRole('region', { name: 'Запись к врачу' })
  return { user, path: () => decodeURI(router.state.location.pathname) }
}

describe('«Добавить» на карте страницы: барьер и серая зона', () => {
  it('барьер к выбранной точке записан в её барьеры', async () => {
    const { user } = await open(`${CLINIC}/elements/point-1`)

    await user.click(await screen.findByRole('button', { name: 'Добавить' }))
    await user.click(screen.getByRole('menuitem', { name: 'Барьер' }))
    await user.type(screen.getByRole('textbox', { name: 'Что мешает' }), 'Нет окон{Enter}')

    await waitFor(() =>
      expect(written().nodes.find(({ id }) => id === '1')).toMatchObject({
        barriers: [{ text: 'Нет окон' }],
      }),
    )
  })

  it('серая зона: участок по двум точкам — запись, новая зона в адресе', async () => {
    const { user, path } = await open()

    await user.click(await screen.findByRole('button', { name: 'Добавить' }))
    await user.click(screen.getByRole('menuitem', { name: 'Серая зона' }))
    await user.keyboard('{ArrowUp}{ArrowLeft}{Enter}{ArrowDown}{Enter}')

    await waitFor(() => expect(path()).toBe(`${CLINIC}/elements/zone-z1`))
    expect(written().zones).toEqual([
      { id: 'z1', kind: 'серая зона', from: '1', to: '3', lanes: ['a', 'b'] },
    ])
    expect(screen.queryByText(/^Выберите последнюю точку участка/)).not.toBeInTheDocument()
  })

  it('коридор с выбранного события: запись, новый коридор в адресе и его панель справа', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: {
        content: JSON.stringify({
          ...CONTENT,
          nodes: [
            ...CONTENT.nodes,
            { id: 'С1', type: 'event', lane: 'b', name: 'Запись создана' },
            { id: 'С2', type: 'event', lane: 'b', name: 'Пациент пришёл' },
          ],
        }),
      },
    })
    const { user, path } = await open(`${CLINIC}/elements/event-С1`)
    await user.click(await screen.findByRole('button', { name: 'Добавить' }))
    await user.click(screen.getByRole('menuitem', { name: 'Коридор' }))
    await user.keyboard('{Enter}')

    await waitFor(() => expect(path()).toBe(`${CLINIC}/elements/corridor-k1`))
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: 'после «Запись создана»',
      }),
    ).toBeInTheDocument()
  })
})
