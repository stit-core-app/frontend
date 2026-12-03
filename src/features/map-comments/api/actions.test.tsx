import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSaveStatus } from '@/entities/change'
import { type MapComments, mapCommentsQueryKey, mapCommentsQueryOptions } from '@/entities/comment'
import { projectQueryOptions } from '@/entities/project'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { Toaster } from '@/shared/ui/toast'
import { useCommentsUi } from '../model/store'
import { commentActions, restoreRemoved } from './actions'

setupMockApi('populated')

const HOME = 'xpm:point:zapis-k-vrachu/2'
const clinicId = () => db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''
const url = (tail = '') => `/api/projects/${clinicId()}/maps/zapis-k-vrachu/comments${tail}`
const problem = (status: number, code: string) => HttpResponse.json({ status, code }, { status })

async function setup() {
  const client = createTestQueryClient()
  await client.fetchQuery(projectQueryOptions('clinic'))
  await client.fetchQuery(xpmMapQueryOptions('clinic', 'zapis-k-vrachu'))
  await client.fetchQuery(mapCommentsQueryOptions('clinic', 'zapis-k-vrachu'))
  const list = () =>
    client.getQueryData<MapComments>(mapCommentsQueryKey('clinic', 'zapis-k-vrachu'))
  return { client, list, actions: commentActions(client, 'clinic', 'zapis-k-vrachu', HOME) }
}

beforeEach(() => {
  useCommentsUi.setState({ removed: null, failed: null, lost: null, target: null })
  useSaveStatus.setState({ status: { kind: 'idle' } })
})

describe('commentActions', () => {
  it('новая ветка, ответ и решение сразу в списке карты', async () => {
    const { actions, list } = await setup()

    expect(await actions.post({ ref: HOME, text: 'Почему так?' })).toBe(true)
    const made = list()?.threads.find(({ ref }) => ref === HOME)
    expect(made?.posts[0]?.text).toBe('Почему так?')
    expect(list()?.counts.open).toBe(4)

    expect(await actions.reply(made?.id ?? 0, 'Потому что')).toBe(true)
    expect(list()?.threads.find(({ ref }) => ref === HOME)?.replies).toBe(1)

    expect(await actions.state(made?.id ?? 0, 'решён')).toBe(true)
    expect(list()?.counts).toEqual({ open: 3, resolved: 2 })
  })

  it('карту загрузили из файлов — кабинет берёт её заново и повторяет запись один раз', async () => {
    const { actions, list } = await setup()
    let maps = 0
    server.events.on('request:start', ({ request }) => {
      if (new URL(request.url).pathname.endsWith('/maps/zapis-k-vrachu')) maps += 1
    })
    server.use(http.post(url(), () => problem(409, 'EXCHANGE_MAP_VIEW_STALE'), { once: true }))

    expect(await actions.post({ ref: HOME, text: 'Вопрос' })).toBe(true)
    server.events.removeAllListeners('request:start')
    expect(maps).toBe(1)
    expect(list()?.counts.open).toBe(4)
  })

  it('запись не прошла — сообщение у элемента; «Повторить» пишет то же и снимает сообщение', async () => {
    const { actions, list } = await setup()
    server.use(http.post(url(), () => problem(500, 'INTERNAL'), { once: true }))

    expect(await actions.post({ ref: HOME, text: 'Вопрос' })).toBe(false)
    const failed = useCommentsUi.getState().failed
    expect(failed).toMatchObject({ where: 'clinic/zapis-k-vrachu', home: HOME })

    expect(await failed?.retry()).toBe(true)
    expect(useCommentsUi.getState().failed).toBeNull()
    expect(list()?.counts.open).toBe(4)
  })

  it('ветки уже нет или она уже в этом состоянии — без сообщения, список заново', async () => {
    const { actions, client } = await setup()
    const refetched = vi.spyOn(client, 'invalidateQueries')

    expect(await actions.state(42, 'решён')).toBe(true)
    expect(await actions.state(3, 'решён')).toBe(true)
    expect(useCommentsUi.getState().failed).toBeNull()
    expect(refetched).toHaveBeenCalledWith({
      queryKey: mapCommentsQueryKey('clinic', 'zapis-k-vrachu'),
    })
  })

  it('удаление без окна: уведомление с «Отменить», которое возвращает ветку', async () => {
    const user = userEvent.setup()
    render(<Toaster />)
    const { actions, list } = await setup()

    await act(async () => {
      expect(await actions.remove(1)).toBe(true)
    })
    expect(list()?.threads.map(({ id }) => id)).not.toContain(1)
    expect(screen.getByText('Комментарий удалён')).toBeVisible()
    expect(useCommentsUi.getState().removed).toMatchObject({ id: 1, home: HOME })

    await user.click(screen.getByRole('button', { name: 'Отменить' }))
    await waitFor(() => expect(list()?.threads.map(({ id }) => id)).toContain(1))
    expect(useCommentsUi.getState().removed).toBeNull()
  })

  it('удалённую не вернуть после переноса карты из файлов — сообщение у элемента до следующей записи', async () => {
    render(<Toaster />)
    const { actions, client } = await setup()
    server.use(http.post(url('/4/restore'), () => problem(409, 'COMMENT_RESTORE_UNAVAILABLE')))

    await act(async () => {
      expect(await actions.restore(4)).toBe(false)
    })
    expect(useCommentsUi.getState().lost).toEqual({ where: 'clinic/zapis-k-vrachu', home: HOME })
    expect(useCommentsUi.getState().failed).toBeNull()
    expect(screen.queryByText('Комментарий уже не вернуть: карту перенесли из файлов')).toBeNull()

    const other = commentActions(client, 'clinic', 'zapis-k-vrachu', 'xpm:point:zapis-k-vrachu/3')
    expect(await other.post({ ref: 'xpm:point:zapis-k-vrachu/3', text: 'Другой элемент' })).toBe(
      true,
    )
    expect(useCommentsUi.getState().lost).not.toBeNull()
    expect(await actions.post({ ref: HOME, text: 'Ещё вопрос' })).toBe(true)
    expect(useCommentsUi.getState().lost).toBeNull()
  })
})

it('карты нет в кеше — запись уходит без отметки загрузки, сервер её не принимает', async () => {
  const client = createTestQueryClient()
  const actions = commentActions(client, 'clinic', 'zapis-k-vrachu', HOME)

  expect(await actions.post({ ref: HOME, text: 'Вопрос' })).toBe(false)
  expect(useCommentsUi.getState().failed?.home).toBe(HOME)
})

describe('restoreRemoved', () => {
  it('Ctrl+Z возвращает удалённую ветку этой карты один раз', async () => {
    const { actions, client, list } = await setup()
    await actions.remove(2)

    expect(restoreRemoved(client, 'stit-core', 'kak-rabotat')).toBe(false)
    expect(restoreRemoved(client, 'clinic', 'zapis-k-vrachu')).toBe(true)
    await waitFor(() => expect(list()?.threads.map(({ id }) => id)).toContain(2))
    expect(restoreRemoved(client, 'clinic', 'zapis-k-vrachu')).toBe(false)
  })

  it('правку карты записали после удаления — Ctrl+Z отменяет её, а не удаление', async () => {
    const { actions, client } = await setup()
    await actions.remove(2)
    useSaveStatus.setState({ status: { kind: 'written', at: new Date(Date.now() + 1000) } })

    expect(restoreRemoved(client, 'clinic', 'zapis-k-vrachu')).toBe(false)
    useSaveStatus.setState({ status: { kind: 'written', at: new Date(0) } })
    expect(restoreRemoved(client, 'clinic', 'zapis-k-vrachu')).toBe(true)
  })
})
