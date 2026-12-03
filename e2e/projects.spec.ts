import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

for (const [path, heading] of [
  ['/', 'Проекты'],
  ['/projects/clinic', 'Карты проекта «Сеть клиник»'],
] as const) {
  test(`доступность ${path} — axe с контрастом`, async ({ page, api }) => {
    await api.scenario('populated')
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expectAccessible(page, path)
  })
}

test('проекты: плитки в ряд — со снимком и картами; плитка открывает карты проекта, ссылка карты — карту', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto('/')
  const clinic = page.getByRole('article', { name: 'Сеть клиник' })
  // две встроенные плитки и пунктирная — в одном ряду
  const tops = await Promise.all(
    [page.getByRole('article', { name: 'stit-core' }), clinic].map(
      async (tile) => (await tile.boundingBox())?.y,
    ),
  )
  expect(tops[0]).toBe(tops[1])
  await expect(page.getByText(/^Здесь появятся проекты заказчиков/)).toBeVisible()
  const maps = clinic.getByRole('list', { name: 'Карты проекта «Сеть клиник»' })
  await expect(maps.getByRole('link')).toHaveText([
    'Запись к врачу',
    'Дозвон в клинику',
    'Забор биоматериала',
  ])
  await expect(clinic.locator('canvas')).toBeVisible()

  await maps.getByRole('link', { name: 'Запись к врачу' }).click()
  await expect(page).toHaveURL('/projects/clinic/maps/zapis-k-vrachu')
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()

  await page.goBack()
  await clinic.getByRole('link', { name: 'Сеть клиник' }).click()
  await expect(page).toHaveURL('/projects/clinic')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' }),
  ).toBeVisible()
})

test('карты проекта: три карты — без поиска, карточка открывает карту', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto('/projects/clinic')
  await expect(page.getByRole('article')).toHaveCount(3)
  await expect(page.getByRole('searchbox')).toHaveCount(0)
  const card = page.getByRole('article', { name: 'Запись к врачу' })
  await expect(card.getByText('Последняя правка: 30 ноября')).toBeVisible()
  await card.getByRole('link', { name: 'Запись к врачу' }).click()
  await expect(page).toHaveURL('/projects/clinic/maps/zapis-k-vrachu')
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

test('проект заказчика: «⋯» — в архив и обратно; вкладки — пока в архиве есть проект', async ({
  page,
  api,
}) => {
  await api.scenario('overflow-many')
  await page.goto('/')
  await page.getByRole('button', { name: 'Действия с проектом «Проект 1»' }).click()
  await page.getByRole('menuitem', { name: 'Архивировать' }).click()
  await expect(page.getByText('Проект «Проект 1» в архиве')).toBeVisible()
  await page.getByRole('tab', { name: 'В архиве' }).click()
  await expect(page.getByRole('tabpanel').getByRole('link')).toHaveCount(1)
  await expectAccessible(page, '/ — вкладка «В архиве»')
  await page.getByRole('button', { name: 'Вернуть из архива' }).click()
  await expect(page.getByText('Проект «Проект 1» вернули из архива')).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
})

test('карты проекта: «Добавить карту» — ошибки в окне, новая карта открыта на холсте', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto('/projects/clinic')
  await page.getByRole('button', { name: 'Добавить карту' }).click()
  const dialog = page.getByRole('dialog', { name: 'Добавить карту' })
  await dialog.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(dialog.getByText('Чтобы добавить карту, исправьте 2 поля')).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Название процесса' })).toBeFocused()
  await expectAccessible(page, '/projects/clinic — окно «Добавить карту»')
  await dialog.getByRole('textbox', { name: 'Название процесса' }).fill('Выписка рецепта')
  await dialog.getByRole('radio', { name: 'Как есть' }).check()
  await dialog.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(page).toHaveURL('/projects/clinic/maps/vypiska-recepta')
})
