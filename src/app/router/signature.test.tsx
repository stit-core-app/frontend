import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import { useSaveStatus } from '@/entities/change'
import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

// Холст и окно — ленивые модули: прогрев до тестов, чтобы первый тест не платил за загрузку.
beforeAll(async () => {
  await import('@/pages/_cabinet.projects.$project.maps.$map._canvas.lazy')
  await import('@/features/signature')
})

beforeEach(() => {
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: {
      content: JSON.stringify({
        xpm: 4,
        map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
        lanes: [{ id: 'a', name: 'Пациент', kind: 'актор' }],
        nodes: [{ id: '1', type: 'point', lane: 'a', name: 'Выбор' }],
      }),
    },
  })
})
afterEach(() => act(() => useSaveStatus.getState().setStatus({ kind: 'idle' })))

const dialog = () => screen.findByRole('dialog', { name: 'Задать подпись' })
const unsign = () =>
  db.user.update({ where: { email: { equals: 'me@example.com' } }, data: { name: '' } })

// Точка «Звонок» — с клавиатуры: меню, место у середины окна, Enter, имя и Enter.
async function addCall(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Добавить' }))
  await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
  await user.keyboard('{Enter}')
  await user.type(await screen.findByRole('textbox', { name: 'Имя точки' }), 'Звонок{Enter}')
}

async function openMap() {
  const user = userEvent.setup()
  renderApp(CLINIC)
  await screen.findByRole('region', { name: 'Запись к врачу' })
  return user
}

describe('подпись', () => {
  it('меню кабинета → «Подпись»: окно, «Задать подпись» — «Подпись задана»; «Закрыть» — фокус на «Профиль»', async () => {
    const user = userEvent.setup()
    renderApp('/projects/clinic')
    const sections = await screen.findByRole('navigation', { name: 'Разделы' })
    const profile = within(sections).getByRole('button', { name: 'Профиль' })

    await user.click(profile)
    await user.click(screen.getByRole('menuitem', { name: 'Подпись' }))
    const window = await dialog()
    const field = await within(window).findByRole('textbox', { name: 'Подпись' })
    await user.clear(field)
    await user.type(field, 'аналитик студии')
    await user.click(within(window).getByRole('button', { name: 'Задать подпись' }))

    expect(await within(window).findByRole('status')).toHaveTextContent('Подпись задана')
    await user.click(within(window).getByRole('button', { name: 'Закрыть' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(profile).toHaveFocus()
  })

  it('правка без подписи — окно перед записью; подпись задана — окно уходит, правка записана', async () => {
    unsign()
    const user = await openMap()

    await addCall(user)
    const window = await dialog()
    expect(window).toHaveTextContent('Подпись нужна, чтобы записать правку')
    await user.type(within(window).getByRole('textbox', { name: 'Подпись' }), 'Аналитик{Enter}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
      await within(screen.getByRole('banner')).findByText(/^Записано в \d\d:\d\d$/),
    ).toBeInTheDocument()
  })

  it('окно закрыли — правка ждёт у знака; «Повторить» без подписи открывает окно снова', async () => {
    unsign()
    const user = await openMap()

    await addCall(user)
    await user.click(within(await dialog()).getByRole('button', { name: 'Закрыть' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(await screen.findByRole('button', { name: 'Повторить' }))
    expect(await dialog()).toBeInTheDocument()
  })
})
