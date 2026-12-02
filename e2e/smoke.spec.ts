import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const MAP = '/projects/klinika/maps/zapis-k-vrachu'

async function signIn(page: Page, password: string) {
  await page.getByLabel('Почта').fill('me@example.com')
  await page.getByLabel('Пароль').fill(password)
  await page.getByRole('button', { name: 'Войти' }).click()
}

async function expectAccessible(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(', ')}`),
    `нарушения доступности: ${where}`,
  ).toEqual([])
}

test('вход: неверная пара — сообщение, верная — туда, куда шёл; сессия переживает перезагрузку', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto(MAP)
  await expect(page).toHaveURL(`/login?redirect=${encodeURIComponent(MAP)}`)

  await signIn(page, 'не-тот-пароль')
  await expect(page.getByRole('alert')).toHaveText('Неверная почта или пароль')

  await signIn(page, 'password123')
  await expect(page).toHaveURL(MAP)
  await expect(page.getByRole('button', { name: 'Карта: Запись к врачу' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Карта: Запись к врачу' })).toBeVisible()
  await expect(page).toHaveURL(MAP)
})

test('охрана: гость уходит на вход, вошедший — со входа в профиль', async ({ page, api }) => {
  await api.scenario('populated')
  for (const path of ['/', '/todos', '/profile']) {
    await page.goto(path)
    await expect(page).toHaveURL('/login')
  }

  await api.scenario('authenticated')
  await page.goto('/login')
  await expect(page).toHaveURL('/profile')
})

test('оболочка: выбор карты, возврат к последней, раскрытая панель после перезагрузки', async ({
  page,
  api,
}) => {
  await api.scenario('authenticated')
  await page.goto(MAP)
  const other = '/projects/klinika/maps/zabor-biomateriala'

  await page.getByRole('button', { name: 'Карта: Запись к врачу' }).click()
  await page.getByRole('link', { name: 'Забор биоматериала' }).click()
  await expect(page).toHaveURL(other)
  await expect(page.getByRole('navigation', { name: 'Клиника' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  const sections = page.getByRole('navigation', { name: 'Разделы' })
  await expect(sections.getByRole('link')).toHaveText(['Карта', 'Файлы', 'Помощь'])
  await page.getByRole('link', { name: 'Помощь' }).click()
  await expect(page).toHaveURL('/learning')
  await expect(page.getByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Свернуть панель разделов' })).toBeVisible()
  await expect(sections.locator('[aria-current="page"]')).toHaveText(['Помощь'])

  await page.getByRole('link', { name: 'Файлы' }).click()
  await expect(page).toHaveURL(`${other}/files`)
  await page.getByRole('link', { name: 'Карта', exact: true }).click()
  await expect(page).toHaveURL(other)
})

test('раскладка: рамка во всё окно без прокрутки, полотно без полей, панель справа до низа', async ({
  page,
  api,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await api.scenario('authenticated')
  await page.goto(`${MAP}/elements/point-3`)
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(panel.getByRole('heading', { name: 'Дозвон в клинику' })).toBeVisible()

  expect(await page.getByRole('banner').boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 1440,
    height: 48,
  })
  const sections = page.getByRole('navigation', { name: 'Разделы' })
  expect(await sections.boundingBox()).toEqual({ x: 0, y: 48, width: 48, height: 852 })
  // Лист начинается за своей границей в 1 px: сверху и слева.
  expect(await page.getByRole('main').boundingBox()).toEqual({
    x: 49,
    y: 49,
    width: 1391,
    height: 851,
  })
  const canvas = page.getByRole('region', { name: 'Запись к врачу' })
  expect(await canvas.boundingBox()).toEqual(await page.getByRole('main').boundingBox())
  expect(await panel.locator('> div').boundingBox()).toEqual({
    x: 1080,
    y: 49,
    width: 360,
    height: 851,
  })
  // Кнопка панели — на одном месте и у открытой, и у скрытой панели.
  const toggle = panel.getByRole('button')
  const place = await toggle.boundingBox()
  expect(place).toMatchObject({ x: 1384, width: 32, height: 32 })
  await toggle.click()
  await expect(
    panel.getByRole('button', { name: 'Показать панель: Дозвон в клинику' }),
  ).toBeVisible()
  expect(await toggle.boundingBox()).toEqual(place)

  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  expect(await sections.boundingBox()).toMatchObject({ width: 240 })
  const heights = () =>
    page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight])
  expect(await heights()).toEqual([900, 900])

  await page.goto(`${MAP}/files`)
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toBeVisible()
  expect(await heading.boundingBox()).toMatchObject({ x: 241 + 24, y: 49 + 24 })
  expect(await heights()).toEqual([900, 900])
})

test.describe('светлая тема в системе', () => {
  test.use({ colorScheme: 'light' })

  test('тема одна — тёмная: переключателя нет, кабинет остаётся тёмным', async ({ page, api }) => {
    await api.scenario('authenticated')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const { scheme, background } = await page.evaluate(() => ({
      scheme: getComputedStyle(document.documentElement).colorScheme,
      background: getComputedStyle(document.body).backgroundColor,
    }))
    expect(scheme).toBe('dark')
    expect(background).toBe('rgb(17, 14, 10)')
  })
})

test('шрифт — Noto Sans дизайн-системы, прямой и курсив, файлы раздаёт сам кабинет', async ({
  page,
  api,
}) => {
  await api.scenario('authenticated')
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const { family, files } = await page.evaluate(async () => {
    const upright = await document.fonts.load('14px "Noto Sans"', 'Карта map')
    const italic = await document.fonts.load('italic 14px "Noto Sans"', 'Карта map')
    return {
      family: getComputedStyle(document.body).fontFamily,
      files: [...upright, ...italic].map((face) => `${face.style} ${face.status}`),
    }
  })
  expect(family).toMatch(/^"Noto Sans"/)
  expect(files).toEqual(['normal loaded', 'normal loaded', 'italic loaded', 'italic loaded'])
})

test('задачи: созданная, отмеченная и удалённая остаются такими после перезагрузки', async ({
  page,
  api,
}) => {
  await api.scenario('authenticated')
  await page.goto('/todos')
  const items = page.getByRole('main').getByRole('listitem')
  await expect(items).toHaveCount(3)

  const title = page.getByRole('textbox', { name: 'Заголовок задачи' })
  await title.fill('Купить молоко')
  await page.getByRole('button', { name: 'Добавить' }).click()
  // Поле очищается после ответа сервера: после перезагрузки задачу отдаёт он, а не оптимистичная запись.
  await expect(title).toHaveValue('')
  const task = items.filter({ hasText: 'Купить молоко' })
  await page.reload()
  await expect(task).toBeVisible()
  await expect(items).toHaveCount(4)

  await task.getByRole('checkbox').click()
  await expect(task.getByRole('checkbox')).toBeChecked()
  await page.reload()
  await expect(task.getByRole('checkbox')).toBeChecked()

  await task.getByRole('button').click()
  await expect(task).toHaveCount(0)
  await page.reload()
  await expect(items).toHaveCount(3)
  await expect(task).toHaveCount(0)
})

test('выход: сессия кончается на сервере — кабинет снова за входом', async ({ page, api }) => {
  await api.scenario('authenticated')
  await page.goto(MAP)

  await page.getByRole('button', { name: 'Профиль' }).click()
  await page.getByRole('menuitem', { name: 'Выйти' }).click()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('navigation')).toHaveCount(0)

  await page.goto('/todos')
  await expect(page).toHaveURL('/login')
})

test('ошибка сервера: отказ входа показан, форма остаётся рабочей', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto('/login')
  // Сервер ломается, когда форма уже на экране: охрана страницы входа сама читает сессию.
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  await api.scenario('error')

  await signIn(page, 'password123')

  await expect(page.getByRole('alert')).toContainText('Сервис кабинета не отвечает')
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('button', { name: 'Войти' })).toBeEnabled()
})

const PAGES = [
  ['populated', '/login', 'Вход'],
  ['authenticated', '/', 'Проекты заказчиков'],
  ['authenticated', '/learning', 'База знаний'],
  ['authenticated', '/projects/klinika', 'Карты проекта «Клиника»'],
  ['authenticated', MAP, 'Карта «Запись к врачу»'],
  ['authenticated', `${MAP}/elements/point-3`, 'Карта «Запись к врачу»'],
  ['authenticated', `${MAP}/changes`, 'Неразобранные правки'],
  ['authenticated', `${MAP}/files`, 'Файлы карты «Запись к врачу»'],
  ['authenticated', `${MAP}/preps/pervaya`, 'Подготовка к встрече'],
  ['authenticated', `${MAP}/version`, 'Версия карты «Запись к врачу»'],
  ['authenticated', '/net-takogo-adresa', 'Страница не найдена'],
  ['authenticated', '/todos', 'Задачи'],
  ['authenticated', '/profile', 'Профиль'],
] as const

for (const [scenario, path, heading] of PAGES) {
  test(`доступность ${path} — axe с контрастом`, async ({ page, api }) => {
    await api.scenario(scenario)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expectAccessible(page, path)
  })
}

test('доступность раскрытого: меню, список карт, левая панель, ошибки входа — axe с контрастом', async ({
  page,
  api,
}) => {
  await api.scenario('authenticated')
  await page.goto(MAP)

  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  await page.getByRole('button', { name: 'Метод: КПО' }).click()
  await expect(page.getByRole('menu', { name: 'Метод' })).toBeVisible()
  await expectAccessible(page, 'меню методов')

  await page.getByRole('button', { name: 'Карта: Запись к врачу' }).click()
  await expect(page.getByRole('navigation', { name: 'Клиника' })).toBeVisible()
  await expectAccessible(page, 'список карт')

  await page.getByRole('button', { name: 'Профиль' }).click()
  await expect(page.getByRole('menu', { name: 'Меню кабинета' })).toBeVisible()
  await expectAccessible(page, 'меню профиля')

  await page.getByRole('menuitem', { name: 'Выйти' }).click()
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByText('Введите почту')).toBeVisible()
  await expectAccessible(page, 'ошибки полей входа')
})
