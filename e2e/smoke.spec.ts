import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'

test('вход: неверная пара — сообщение, верная — кабинет', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto('/login')

  await page.getByLabel('Email').fill('me@example.com')
  await page.getByLabel('Пароль').fill('не-тот-пароль')
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByRole('alert')).toHaveText('Неверный email или пароль')

  await page.getByLabel('Пароль').fill('password123')
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page).toHaveURL('/profile')
  await expect(page.getByText('me@example.com', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Выйти (me@example.com)' })).toBeVisible()
})

test('охрана: гость уходит на вход, вошедший — со входа в профиль', async ({ page, api }) => {
  await api.scenario('populated')
  for (const path of ['/todos', '/profile']) {
    await page.goto(path)
    await expect(page).toHaveURL('/login')
  }

  await api.scenario('authenticated')
  await page.goto('/login')
  await expect(page).toHaveURL('/profile')
})

test('задачи: созданная, отмеченная и удалённая остаются такими после перезагрузки', async ({
  page,
  api,
}) => {
  await api.scenario('authenticated')
  await page.goto('/todos')
  const items = page.getByRole('listitem')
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
  await page.goto('/profile')

  await page.getByRole('button', { name: 'Выйти (me@example.com)' }).click()
  await expect(page.getByRole('link', { name: 'Войти' })).toBeVisible()

  await page.goto('/todos')
  await expect(page).toHaveURL('/login')
})

test('ошибка сервера: отказ входа показан, форма остаётся рабочей', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto('/login')
  // Сервер ломается, когда форма уже на экране: охрана страницы входа сама читает сессию.
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  await api.scenario('error')

  await page.getByLabel('Email').fill('me@example.com')
  await page.getByLabel('Пароль').fill('password123')
  await page.getByRole('button', { name: 'Войти' }).click()

  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('button', { name: 'Войти' })).toBeEnabled()
})

const PAGES = [
  { scenario: 'populated', path: '/', heading: 'SPA' },
  { scenario: 'populated', path: '/login', heading: 'Вход' },
  { scenario: 'authenticated', path: '/todos', heading: 'Задачи' },
  { scenario: 'authenticated', path: '/profile', heading: 'Профиль' },
] as const

for (const [scheme, name] of [
  ['light', 'светлой'],
  ['dark', 'тёмной'],
] as const) {
  test(`доступность страниц в ${name} схеме — axe с контрастом`, async ({ page, api }) => {
    for (const [index, { scenario, path, heading }] of PAGES.entries()) {
      await api.scenario(scenario)
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      // Схему выбирает кнопка шапки; выбор хранится в браузере и действует на следующих страницах.
      if (scheme === 'dark' && index === 0) {
        await page.getByRole('button', { name: 'Переключить тему' }).click()
      }
      await expect(page.locator('html')).toHaveAttribute('data-scheme', scheme)

      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(', ')}`),
        `нарушения доступности на ${path}`,
      ).toEqual([])
    }
  })
}
