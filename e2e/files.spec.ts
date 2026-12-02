import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const FILES = '/projects/clinic/maps/zapis-k-vrachu/files'

test('файлы карты: дерево, карта картинкой и строками, текст карты, полный путь в буфер', async ({
  page,
  api,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await api.scenario('populated')
  await page.goto(FILES)
  const tree = page.getByRole('tree', { name: 'Файлы карты' })
  const preview = page.getByRole('region', { name: 'Просмотр файла' })

  await expect(tree.getByRole('treeitem', { name: 'map.yaml' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(preview.getByRole('region', { name: 'Карта «Запись к врачу»' })).toBeVisible()
  await expectAccessible(page, 'файлы карты: карта картинкой')

  await preview.getByRole('button', { name: 'Файл' }).click()
  await expect(preview.getByRole('region', { name: 'map.yaml' })).toContainText('xpm: 4')
  await expectAccessible(page, 'файлы карты: карта строками')

  await tree.getByRole('treeitem', { name: 'map.yaml' }).focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(tree.getByRole('treeitem', { name: 'map.md' })).toBeFocused()
  await expect(preview.getByRole('heading', { level: 3, name: 'Запись к врачу' })).toBeVisible()

  await preview.getByRole('button', { name: 'Скопировать полный путь' }).click()
  await expect(preview.getByText('Скопировано')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'docs/xpm/zapis-k-vrachu/map.md',
  )
})

test('лист во всё окно: дерево и просмотр прокручиваются в своих колонках, страница — нет', async ({
  page,
  api,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await api.scenario('populated')
  await page.goto(FILES)
  const preview = page.getByRole('region', { name: 'Просмотр файла' })
  await preview.getByRole('button', { name: 'Файл' }).click()
  await expect(preview.getByRole('region', { name: 'map.yaml' })).toContainText('xpm: 4')

  // Файл длиннее окна: прокручивается просмотр, его шапка с именем файла остаётся сверху.
  expect(await preview.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true)
  await preview.evaluate((node) => node.scrollTo({ top: 2000 }))
  await expect(preview.getByRole('heading', { level: 2, name: 'map.yaml' })).toBeInViewport()
  expect(
    await page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]),
  ).toEqual([900, 900])
})

test('файл, который кабинет не показывает: сообщение вместо текста, сведения на месте; axe', async ({
  page,
  api,
}) => {
  await api.scenario('partial-failure')
  await page.goto(FILES)
  const tree = page.getByRole('tree', { name: 'Файлы карты' })
  const preview = page.getByRole('region', { name: 'Просмотр файла' })

  await tree.getByRole('treeitem', { name: 'map.md' }).click()
  await expect(preview.getByText(/^Этот файл кабинет не показывает/)).toBeVisible()
  await expect(
    preview.getByRole('definition').filter({ hasText: 'Кабинет не показывает' }),
  ).toBeVisible()
  await expectAccessible(page, 'файлы карты: файл, который кабинет не показывает')
})
