import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mapResponse, renderApp } from '@/app/testing'
import { db, HttpResponse, http, server, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

// Две точки и подписанная линия между ними.
const MAP = mapResponse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'a', name: 'Пациент', kind: 'актор' }],
  nodes: [
    { id: '1', type: 'point', lane: 'a', name: 'Выбор' },
    { id: '2', type: 'point', lane: 'a', name: 'Запись' },
  ],
  links: [{ from: '1', to: '2', type: 'ток', label: 'онлайн' }],
})

beforeEach(() => {
  const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })
  server.use(
    http.get(`/api/projects/${clinic?.id ?? ''}/maps/zapis-k-vrachu`, () => HttpResponse.json(MAP)),
  )
})

async function open(path: string) {
  const user = userEvent.setup()
  const { router, container } = renderApp(path)
  const canvas = await screen.findByRole('region', { name: 'Запись к врачу' })
  return {
    user,
    canvas,
    path: () => decodeURI(router.state.location.pathname),
    // Контур выбора рисуется слоем путей; ролей у него нет — смотрим разметку.
    outlined: () => {
      const { innerHTML: html } = container
      return html.includes('xpm-path-selected')
    },
  }
}

describe('линия в адресе', () => {
  it('нажатие на подпись линии ведёт на elements/link-1>2: у линии контур выбора, панель открыта', async () => {
    const { user, canvas, path, outlined } = await open(CLINIC)
    expect(outlined()).toBe(false)

    await user.click(within(canvas).getByText('онлайн'))
    await waitFor(() => expect(path()).toBe(`${CLINIC}/elements/link-1>2`))
    await waitFor(() => expect(outlined()).toBe(true))
    expect(screen.getByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
  })

  it('прямая ссылка на линию открывает её выбранной; Esc прячет панель, второй — снимает выбор', async () => {
    const { user, canvas, path, outlined } = await open(
      `${CLINIC}/elements/${encodeURIComponent('link-1>2')}`,
    )
    expect(outlined()).toBe(true)

    act(() => canvas.focus())
    await user.keyboard('{Escape}')
    expect(outlined()).toBe(true)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(path()).toBe(CLINIC))
    expect(outlined()).toBe(false)
  })

  it('линии из адреса на карте нет — карта открыта, обводить нечего', async () => {
    const { outlined } = await open(`${CLINIC}/elements/${encodeURIComponent('link-2>1')}`)

    expect(outlined()).toBe(false)
  })
})
