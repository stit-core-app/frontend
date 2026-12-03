import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import { renderApp } from '@/app/testing'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')

const CREATE = '/api/projects/:id/maps'
const POINT_MAP = '/api/projects/:id/maps/zapis-k-vrachu/changes'

// Текст — вставкой: посимвольный набор под нагрузкой машины не укладывается в срок теста.
async function fill(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, text: string) {
  await user.click(field)
  await user.paste(text)
}

async function openDialog() {
  const user = userEvent.setup()
  const view = renderApp('/projects/clinic')
  // Первый экран маршрута грузится дольше секунды поиска по умолчанию, когда машина занята.
  await user.click(await screen.findByRole('button', { name: 'Добавить карту' }, { timeout: 3000 }))
  const dialog = await screen.findByRole('dialog', { name: 'Добавить карту' })
  return { user, dialog, ...view }
}

describe('окно «Добавить карту»', () => {
  it('«Добавить» с пустым — сводка ошибок вверху, фокус на названии, ошибки у полей', async () => {
    const { user, dialog, baseElement } = await openDialog()

    await user.click(within(dialog).getByRole('button', { name: 'Добавить' }))

    expect(
      await within(dialog).findByText('Чтобы добавить карту, исправьте 2 поля'),
    ).toBeInTheDocument()
    const name = within(dialog).getByRole('textbox', { name: 'Название процесса' })
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveAccessibleDescription('Укажите название процесса')
    expect(within(dialog).getByRole('group', { name: 'Модальность' })).toHaveAccessibleDescription(
      'Выберите модальность',
    )
    await expectNoA11yViolations(baseElement)
  })

  it('название и модальность — карта записана и открыта на холсте; необязательное уходит, пустое — нет', {
    timeout: 10_000,
  }, async () => {
    const asked: unknown[] = []
    server.use(
      http.post(CREATE, async ({ request }) => {
        asked.push(await request.clone().json())
        return undefined
      }),
    )
    const { user, dialog, router } = await openDialog()

    await fill(
      user,
      within(dialog).getByRole('textbox', { name: 'Название процесса' }),
      'Выписка рецепта',
    )
    await user.click(within(dialog).getByRole('radio', { name: 'Как будет' }))
    await user.click(
      within(dialog).getByRole('button', {
        name: 'Цель, граница, контекст и пара — необязательно',
      }),
    )
    await fill(
      user,
      within(dialog).getByRole('textbox', { name: 'Цель картирования' }),
      'Без очереди',
    )
    await fill(
      user,
      within(dialog).getByRole('textbox', { name: 'С чего процесс начинается' }),
      'Пациент просит рецепт',
    )
    await fill(
      user,
      within(dialog).getByRole('textbox', { name: 'Чем процесс кончается' }),
      'Рецепт у пациента',
    )
    await fill(
      user,
      within(dialog).getByRole('textbox', { name: 'Контекст создания' }),
      'Поликлиника',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Добавить' }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/projects/clinic/maps/vypiska-recepta'),
    )
    const key: unknown = expect.any(String)
    expect(asked).toEqual([
      {
        name: 'Выписка рецепта',
        modality: 'как будет',
        purpose: 'Без очереди',
        boundary: { start: 'Пациент просит рецепт', end: 'Рецепт у пациента' },
        context: 'Поликлиника',
        request_id: key,
      },
    ])
  })

  it('не записал кабинет карту — окно остаётся с введённым и сообщением; повтор — с тем же ключом', {
    timeout: 10_000,
  }, async () => {
    const keys: unknown[] = []
    server.use(
      http.post(CREATE, async ({ request }) => {
        const body: unknown = await request.clone().json()
        keys.push(z.object({ request_id: z.string() }).parse(body).request_id)
        return undefined
      }),
      http.post(CREATE, () => new HttpResponse(null, { status: 503 }), { once: true }),
    )
    const { user, dialog, router } = await openDialog()
    const name = within(dialog).getByRole('textbox', { name: 'Название процесса' })
    await fill(user, name, 'Выписка рецепта')
    await user.click(within(dialog).getByRole('radio', { name: 'Как есть' }))
    await user.click(within(dialog).getByRole('button', { name: 'Добавить' }))

    expect(
      await within(dialog).findByText(
        'Кабинет не добавил карту, но введённое не пропало — повторите',
      ),
    ).toBeInTheDocument()
    expect(name).toHaveValue('Выписка рецепта')

    await user.click(within(dialog).getByRole('button', { name: 'Добавить' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/projects/clinic/maps/vypiska-recepta'),
    )
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
  })

  it('у «Цели» счётчик знаков: от 80 % предела «240 из 300», сверх предела рядом ошибка поля', async () => {
    const { user, dialog } = await openDialog()
    await user.click(
      within(dialog).getByRole('button', {
        name: 'Цель, граница, контекст и пара — необязательно',
      }),
    )
    const purpose = within(dialog).getByRole('textbox', { name: 'Цель картирования' })
    const counter = (text: string) =>
      within(dialog).queryByText(text, { selector: '[aria-hidden="true"]' })
    await user.click(purpose)
    await user.paste('ц'.repeat(239))
    expect(counter('239 из 300')).not.toBeInTheDocument()

    await user.type(purpose, 'ц')
    expect(counter('240 из 300')).toBeInTheDocument()

    await user.paste('ц'.repeat(61))
    expect(counter('301 из 300')).toBeInTheDocument()
    expect(purpose).toHaveAccessibleDescription('Сократите до 300 знаков')
  })

  it('длинная цель — ошибка сразу при вводе; пара той же модальности — ошибка поля после «Добавить»', async () => {
    const { user, dialog } = await openDialog()
    await user.click(
      within(dialog).getByRole('button', {
        name: 'Цель, граница, контекст и пара — необязательно',
      }),
    )
    const purpose = within(dialog).getByRole('textbox', { name: 'Цель картирования' })
    await user.click(purpose)
    await user.paste('ц'.repeat(301))
    expect(purpose).toHaveAccessibleDescription('Сократите до 300 знаков')
    await user.clear(purpose)

    const relation = within(dialog).getByRole('combobox', { name: 'Пара или точка' })
    await user.click(relation)
    await user.click(await screen.findByRole('option', { name: 'Дозвон в клинику, Как есть' }))
    await fill(user, within(dialog).getByRole('textbox', { name: 'Название процесса' }), 'Дозвон')
    await user.click(within(dialog).getByRole('radio', { name: 'Как есть' }))
    await user.click(within(dialog).getByRole('button', { name: 'Добавить' }))

    expect(
      await within(dialog).findByText('Чтобы добавить карту, исправьте 1 поле'),
    ).toBeInTheDocument()
    expect(relation).toHaveAccessibleDescription('Пара — карта другой модальности')
    await waitFor(() => expect(relation).toHaveFocus())
  })

  it('«Пара или точка» снимают тем же пунктом списка: карта уходит без пары', {
    timeout: 10_000,
  }, async () => {
    const sent: unknown[] = []
    server.use(
      http.post(CREATE, async ({ request }) => {
        sent.push(await request.clone().json())
        return undefined
      }),
    )
    const { user, dialog } = await openDialog()
    await fill(user, within(dialog).getByRole('textbox', { name: 'Название процесса' }), 'Дозвон')
    await user.click(within(dialog).getByRole('radio', { name: 'Как будет' }))
    await user.click(
      within(dialog).getByRole('button', {
        name: 'Цель, граница, контекст и пара — необязательно',
      }),
    )
    const relation = within(dialog).getByRole('combobox', { name: 'Пара или точка' })
    await user.click(relation)
    await user.click(await screen.findByRole('option', { name: 'Дозвон в клинику, Как есть' }))
    expect(relation).toHaveValue('Дозвон в клинику')

    await user.click(relation)
    await user.click(screen.getByRole('option', { name: 'Дозвон в клинику, Как есть' }))
    expect(relation).toHaveValue('')
    await user.click(within(dialog).getByRole('button', { name: 'Добавить' }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).not.toHaveProperty('pair')
  })

  it('точка другой карты — связь второй записью; не прошла — над холстом сообщение, «Повторить» её пишет', {
    timeout: 10_000,
  }, async () => {
    const asked: unknown[] = []
    server.use(
      http.post(POINT_MAP, () => new HttpResponse(null, { status: 503 }), { once: true }),
      http.post(POINT_MAP, async ({ request }) => {
        asked.push(await request.clone().json())
        return undefined
      }),
    )
    const { user, dialog } = await openDialog()
    await fill(
      user,
      within(dialog).getByRole('textbox', { name: 'Название процесса' }),
      'Хочу к врачу',
    )
    await user.click(within(dialog).getByRole('radio', { name: 'Как есть' }))
    await user.click(
      within(dialog).getByRole('button', {
        name: 'Цель, граница, контекст и пара — необязательно',
      }),
    )
    await user.click(within(dialog).getByRole('combobox', { name: 'Пара или точка' }))
    await user.click(
      await screen.findByRole('option', {
        name: 'Хочу к врачу!, Точка карты «Запись к врачу»',
      }),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Добавить' }))

    const alert = await screen.findByText(
      'Карта добавлена, но точка «Хочу к врачу!» не связана с ней — повторите',
    )
    expect(alert).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Повторить' }))

    await waitFor(() =>
      expect(
        screen.queryByText(
          'Карта добавлена, но точка «Хочу к врачу!» не связана с ней — повторите',
        ),
      ).not.toBeInTheDocument(),
    )
    const link: unknown = expect.objectContaining({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'map' },
      value: 'hochu-k-vrachu',
    })
    expect(asked).toEqual([link])
  })

  it('в архивном проекте кнопки нет', async () => {
    db.project.update({ where: { org: { equals: 'clinic' } }, data: { state: 'archived' } })
    renderApp('/projects/clinic')

    expect(await screen.findByText(/^Проект в архиве, его можно только читать/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Добавить карту' })).not.toBeInTheDocument()
  })
})
