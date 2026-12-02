import type { Page } from '@playwright/test'
import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const MAP = '/projects/klinika/maps/zapis-k-vrachu'

async function signIn(page: Page, password: string) {
  await page.getByLabel('Почта').fill('me@example.com')
  await page.getByLabel('Пароль').fill(password)
  await page.getByRole('button', { name: 'Войти' }).click()
}

test('вход: неверная пара — сообщение, верная — туда, куда шёл; сессия переживает перезагрузку', async ({
  page,
  api,
}) => {
  await api.scenario('populated', { signedIn: false })
  await page.goto(MAP)
  await expect(page).toHaveURL(`/login?redirect=${encodeURIComponent(MAP)}`)

  await signIn(page, 'не-тот-пароль')
  await expect(page.getByRole('alert')).toHaveText(
    'Почта или пароль не подошли. Проверьте раскладку и Caps Lock',
  )

  await signIn(page, 'password123')
  await expect(page).toHaveURL(MAP)
  await expect(page.getByRole('button', { name: 'Карта: Запись к врачу' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Карта: Запись к врачу' })).toBeVisible()
  await expect(page).toHaveURL(MAP)
})

test('охрана: гость уходит на вход, вошедший — со входа к проектам', async ({ page, api }) => {
  await api.scenario('populated', { signedIn: false })
  await page.goto('/')
  await expect(page).toHaveURL('/login')
  await page.goto('/learning')
  await expect(page).toHaveURL(`/login?redirect=${encodeURIComponent('/learning')}`)

  await api.scenario('populated')
  await page.goto('/login')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Проекты заказчиков' })).toBeVisible()
})

test('выход: сессия кончается на сервере — кабинет снова за входом', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(MAP)

  await page.getByRole('button', { name: 'Профиль' }).click()
  await page.getByRole('menuitem', { name: 'Выйти' }).click()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('navigation')).toHaveCount(0)

  await page.goto('/learning')
  await expect(page).toHaveURL(`/login?redirect=${encodeURIComponent('/learning')}`)
})

test('нет связи: отказ входа показан, форма остаётся рабочей', async ({ page, api }) => {
  await api.scenario('populated', { signedIn: false })
  await page.goto('/login')
  // Связь пропадает, когда форма уже на экране: охрана страницы входа сама читает сессию.
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  await api.scenario('offline', { signedIn: false })

  await signIn(page, 'password123')

  await expect(page.getByRole('alert')).toContainText('Сервис кабинета не отвечает')
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('button', { name: 'Войти' })).toBeEnabled()
})

test('доступность входа: форма и ошибки полей — axe с контрастом', async ({ page, api }) => {
  await api.scenario('populated', { signedIn: false })
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1, name: 'Вход' })).toBeVisible()
  await expectAccessible(page, '/login')

  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByText('Введите почту')).toBeVisible()
  await expectAccessible(page, 'ошибки полей входа')
})
