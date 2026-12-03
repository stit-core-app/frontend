import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import { renderApp } from '@/app/testing'
import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

const review = () =>
  screen.findByRole('complementary', { name: 'Что разобрать' }, { timeout: 10_000 })

describe('разбор зоны по адресу', () => {
  it('адрес зоны открывает её разбор справа: вид и участок, что неясно, место по ходу карты', {
    timeout: 20_000,
  }, async () => {
    renderApp(`${CLINIC}/elements/zone-z1`)
    const panel = within(await review())

    expect(
      panel.getByRole('heading', {
        level: 3,
        name: 'Серая зона, от «Сверка результатов» до «Разбор результатов»',
      }),
    ).toBeVisible()
    expect(panel.getByText(/^Как результат попадает в карту пациента/)).toBeVisible()
    expect(panel.getByRole('status')).toHaveTextContent('Зона 1 из 2')
    expect(panel.getByRole('button', { name: 'Изменить участок' })).toBeVisible()
    expect(screen.queryByRole('complementary', { name: 'Элемент карты' })).not.toBeInTheDocument()
  })

  it('«К следующей зоне» ведёт на адрес следующей зоны, дорожка зоны — в панель дорожки', {
    timeout: 20_000,
  }, async () => {
    const user = userEvent.setup()
    const { router } = renderApp(`${CLINIC}/elements/zone-z1`)

    await user.click(within(await review()).getByRole('button', { name: 'К следующей зоне' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/zone-z2`))
    const next = within(await review())
    expect(
      next.getByRole('heading', {
        level: 3,
        name: 'Белое пятно, от «Разбор результатов» до «Рекомендации на руках»',
      }),
    ).toBeVisible()
    expect(next.getByRole('status')).toHaveTextContent('Зона 2 из 2')
    // Участок правят у серой зоны: у белого пятна поля нет.
    expect(next.queryByRole('button', { name: 'Изменить участок' })).not.toBeInTheDocument()

    await user.click(next.getByRole('button', { name: 'Пациент' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`${CLINIC}/elements/lane-patient`),
    )
    expect(await screen.findByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
  })

  it('Esc по шагам: первый прячет разбор — адрес прежний, второй снимает выбор — адрес карты', {
    timeout: 20_000,
  }, async () => {
    const user = userEvent.setup()
    const { router } = renderApp(`${CLINIC}/elements/zone-z2`)
    await review()

    await user.keyboard('{Escape}')
    expect(router.state.location.pathname).toBe(`${CLINIC}/elements/zone-z2`)
    expect(screen.getByRole('button', { name: /^Показать панель/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await user.keyboard('{Escape}')
    await waitFor(() => expect(router.state.location.pathname).toBe(CLINIC))
    expect(screen.queryByRole('complementary', { name: 'Что разобрать' })).not.toBeInTheDocument()
  })

  it('поиск находит зону по её полю, строка открывает разбор зоны', {
    timeout: 20_000,
  }, async () => {
    const user = userEvent.setup()
    const { router } = renderApp(CLINIC)
    const tools = await screen.findByRole(
      'toolbar',
      { name: 'Инструменты карты' },
      { timeout: 10_000 },
    )

    await user.click(within(tools).getByRole('button', { name: 'Поиск по карте' }))
    await user.type(screen.getByRole('searchbox', { name: 'Найти на карте' }), 'тревожный')
    const search = within(screen.getByRole('complementary', { name: 'Поиск по карте' }))
    await user.click(search.getByRole('button', { name: /^Белое пятно/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/zone-z2`))
    expect(within(await review()).getByRole('status')).toHaveTextContent('Зона 2 из 2')
  })

  it('зоны с таким id на карте нет — панель «Элемента нет на карте»', {
    timeout: 20_000,
  }, async () => {
    renderApp(`${CLINIC}/elements/zone-z9`)
    const panel = within(
      await screen.findByRole('complementary', { name: 'Элемент карты' }, { timeout: 10_000 }),
    )
    expect(panel.getByRole('heading', { name: 'Элемента нет на карте' })).toBeVisible()
  })
})

describe('участок серой зоны в её разборе', () => {
  // Пациент — две точки по току, клиника — одна; зона — от первой точки пациента до второй.
  const content = (status: 'draft' | 'stable') => ({
    xpm: 4,
    map: { name: 'Запись к врачу', modality: 'как есть', status },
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
    zones: [{ id: 'z1', kind: 'серая зона', from: '1', to: '2', lanes: ['a'] }],
  })
  const setContent = (status: 'draft' | 'stable') =>
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { status, content: JSON.stringify(content(status)) },
    })
  const Zones = z.object({ zones: z.array(z.looseObject({ id: z.string() })) })
  const written = () =>
    Zones.parse(
      JSON.parse(db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })?.content ?? ''),
    ).zones

  it('«Изменить участок» — точки на карте; новый участок записан и стоит в поле', {
    timeout: 20_000,
  }, async () => {
    setContent('draft')
    const user = userEvent.setup()
    renderApp(`${CLINIC}/elements/zone-z1`)
    const panel = within(await review())

    expect(panel.getByText('от «Выбор» до «Запись»')).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Изменить участок' }))
    expect(
      screen.getByText('Выберите первую точку участка: нажатием или стрелками и Enter'),
    ).toBeInTheDocument()
    await user.keyboard('{ArrowUp}{ArrowLeft}{Enter}{ArrowDown}{Enter}')

    await waitFor(() =>
      expect(written()).toEqual([
        { id: 'z1', kind: 'серая зона', from: '1', to: '3', lanes: ['a', 'b'] },
      ]),
    )
    expect(await panel.findByText('от «Выбор» до «Звонок»')).toBeVisible()
    expect(screen.queryByText(/^Выберите последнюю точку участка/)).not.toBeInTheDocument()
  })

  it('на карте, которую только читают, поля «Участок» и «Изменить участок» нет', {
    timeout: 20_000,
  }, async () => {
    setContent('stable')
    renderApp(`${CLINIC}/elements/zone-z1`)
    const panel = within(await review())

    expect(panel.getByRole('heading', { level: 3 })).toHaveTextContent('от «Выбор» до «Запись»')
    expect(panel.queryByRole('button', { name: 'Изменить участок' })).not.toBeInTheDocument()
    expect(panel.queryByText('Участок')).not.toBeInTheDocument()
  })
})
