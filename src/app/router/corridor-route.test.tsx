import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

// Коридор открыт: события конца нет.
const OPEN = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'r', name: 'Регистратура', kind: 'агент' }],
  nodes: [
    { id: 'С2', type: 'event', lane: 'r', name: 'Запись создана' },
    { id: 'С3', type: 'event', lane: 'r', name: 'Запись отменена' },
  ],
  links: [],
  corridors: [{ id: 'k1', from: 'С2', event: 'С3' }],
}

const panel = () =>
  screen.findByRole('complementary', { name: 'Элемент карты' }, { timeout: 10_000 })

describe('коридор по адресу', () => {
  it('адрес коридора открывает его панель: вид, «от «…» до «…»», событие внутри, начало, конец и уточнение', {
    timeout: 20_000,
  }, async () => {
    renderApp(`${CLINIC}/elements/corridor-k1`)
    const view = within(await panel())

    expect(view.getByText('Коридор')).toBeVisible()
    expect(
      view.getByRole('heading', { level: 2, name: 'от «Запись создана» до «Пациент пришёл»' }),
    ).toBeVisible()
    expect(view.getAllByRole('term').map((term) => term.textContent)).toEqual([
      'Событие внутри коридора',
      'Начало — событие',
      'Конец — событие',
      'Уточнение',
    ])
    const values = view.getAllByRole('definition')
    expect(values).toHaveLength(4)
    expect(values[0]).toHaveTextContent('Запись отменена')
    expect(values[1]).toHaveTextContent('Запись создана')
    expect(values[2]).toHaveTextContent('Пациент пришёл')
    expect(values[3]).toHaveTextContent('Отменить запись пациент может в любой момент до визита')
  })

  it('событие коридора — ссылка в панель события; нажатие полосы на карте выбирает коридор', {
    timeout: 20_000,
  }, async () => {
    const user = userEvent.setup()
    const { router } = renderApp(`${CLINIC}/elements/corridor-k1`)

    await user.click(within(await panel()).getByRole('button', { name: 'Запись отменена' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/event-С3`))

    await user.click(
      screen.getByRole('button', { name: 'Коридор от «Запись создана» до «Пациент пришёл»' }),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`${CLINIC}/elements/corridor-k1`),
    )
    expect(
      screen.getByRole('button', {
        name: 'Коридор от «Запись создана» до «Пациент пришёл»',
        pressed: true,
      }),
    ).toBeInTheDocument()
  })

  it('открытый коридор — «после «…»»; у конца — подсказка, что коридор открыт; без уточнения его строки нет', {
    timeout: 20_000,
  }, async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { content: JSON.stringify(OPEN) },
    })
    renderApp(`${CLINIC}/elements/corridor-k1`)
    const view = within(await panel())

    expect(view.getByRole('heading', { level: 2, name: 'после «Запись создана»' })).toBeVisible()
    expect(view.getAllByRole('term')).toHaveLength(3)
    expect(view.getAllByRole('definition')[2]).toHaveTextContent('Без конца коридор открыт')
  })

  it('коридора нет на карте — «Элемента нет на карте»', { timeout: 20_000 }, async () => {
    renderApp(`${CLINIC}/elements/corridor-k9`)
    expect(
      await within(await panel()).findByRole('heading', { name: 'Элемента нет на карте' }),
    ).toBeVisible()
  })
})
