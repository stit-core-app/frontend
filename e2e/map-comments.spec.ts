import type { Page } from '@playwright/test'
import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

const tool = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('button', { name })

test('комментарии карты: число открытых на островке, список справа, строка ведёт к ветке в панели элемента', async ({
  page,
}) => {
  await tool(page, 'Открытые комментарии: 3').click()
  const view = page.getByRole('complementary', { name: 'Комментарии карты' })
  await expect(view.getByRole('button', { name: 'Открытые: 3' })).toBeVisible()
  await expect(view.getByRole('button', { name: 'Решённые: 1' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expectAccessible(page, 'комментарии карты')

  await view.getByRole('button', { name: /Дозвон в клинику/ }).click()
  await expect(page).toHaveURL(/\/elements\/point-3$/)
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(panel.getByRole('button', { name: 'Комментарии: 1' })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  await expect(
    panel.getByText('Точка: так её называет регистратура, канал — телефон'),
  ).toBeVisible()
  await expectAccessible(page, 'ветка в панели элемента')
})

test('комментарий у элемента: новый, решить, удалить без окна и вернуть из уведомления', async ({
  page,
}) => {
  await page.goto(`${CLINIC}/elements/point-2`)
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await panel.getByRole('button', { name: 'К комментариям' }).click()
  const field = panel.getByRole('textbox', { name: 'Комментарий' })
  await expect(field).toBeFocused()

  await field.fill('Почему выбор врача до времени?')
  await panel.getByRole('button', { name: 'Прокомментировать' }).click()
  await expect(panel.getByText('Почему выбор врача до времени?')).toBeVisible()
  await expect(field).toHaveValue('')
  await expect(tool(page, 'Открытые комментарии: 4')).toBeVisible()

  await panel.getByRole('button', { name: 'Решить комментарий' }).click()
  await expect(panel.getByRole('button', { name: 'Открыть снова' })).toBeFocused()
  await expect(tool(page, 'Открытые комментарии: 3')).toBeVisible()

  await panel.getByRole('button', { name: 'Удалить комментарий' }).click()
  await expect(page.getByText('Комментарий удалён')).toBeVisible()
  await expect(panel.getByText('Почему выбор врача до времени?')).toHaveCount(0)
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Комментарий удалён' })
    .getByRole('button', { name: 'Отменить' })
    .click()
  await expect(panel.getByText('Почему выбор врача до времени?')).toBeVisible()
  await expectAccessible(page, 'комментарии элемента')
})

test('у знака — число открытых веток; нажатие открывает панель на ветке', async ({ page }) => {
  const mark = page
    .getByRole('region', { name: 'Запись к врачу' })
    .getByRole('button', { name: 'Комментарии, 1: Дозвон в клинику' })
  await expect(mark).toHaveText('1')
  await mark.click()

  await expect(page).toHaveURL(/\/elements\/point-3$/)
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(panel.getByRole('button', { name: 'Комментарии: 1' })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  await expectAccessible(page, 'отметка комментариев у знака')
})
