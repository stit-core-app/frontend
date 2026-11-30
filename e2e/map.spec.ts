import AxeBuilder from '@axe-core/playwright'
import type { Locator } from '@playwright/test'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('authenticated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('элемента нет на экране')
  return box
}

test('карта: настоящие размеры текстов — подписи и знаки не лежат друг на друге', async ({
  page,
}) => {
  const overlaps = await page.evaluate(() => {
    // подпись зоны — по ширине блока, а не строк: справа от коротких строк её блок может задеть соседей
    const items = [...document.querySelectorAll('.xpm-sign, .xpm-text > :not(.xpm-zone-text)')]
    const boxes = items.map((item) => ({
      name: item.getAttribute('aria-label') ?? item.textContent,
      box: item.getBoundingClientRect(),
    }))
    return boxes.flatMap(({ name, box }, index) =>
      boxes
        .slice(index + 1)
        .filter(
          ({ box: other }) =>
            box.left < other.right - 1 &&
            other.left < box.right - 1 &&
            box.top < other.bottom - 1 &&
            other.top < box.bottom - 1,
        )
        .map((other) => `${name} × ${other.name}`),
    )
  })

  expect(overlaps).toEqual([])
  await expect(page.getByText('Этим линиям на карте нет места')).toHaveCount(0)
})

test('карта: масштаб кнопками, колесом и клавишами', async ({ page }) => {
  const sign = page.getByRole('button', { name: /, 1$/ }).first()
  const scale = page.getByRole('group', { name: 'Движение по карте' }).getByRole('status')
  await expect(scale).toHaveText('75 %')
  const start = await boxOf(sign)

  await page.getByRole('button', { name: 'Приблизить' }).click()
  await expect(scale).toHaveText('100 %')
  await expect.poll(async () => (await boxOf(sign)).width).toBeCloseTo((start.width * 4) / 3, 1)

  // Точка карты под указателем при Ctrl и колесе остаётся под ним.
  const before = await boxOf(sign)
  const x = before.x + before.width / 2
  const y = before.y + before.height / 2
  await page.mouse.move(x, y)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, 300)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await boxOf(sign)).width).toBeLessThan(before.width - 4)
  const after = await boxOf(sign)
  expect(Math.abs(after.x + after.width / 2 - x)).toBeLessThan(1.5)
  expect(Math.abs(after.y + after.height / 2 - y)).toBeLessThan(1.5)

  await sign.focus()
  await page.keyboard.press('0')
  await expect(scale).toHaveText('100 %')

  await page.getByRole('button', { name: 'Вся карта' }).click()
  await expect
    .poll(async () => {
      const map = await boxOf(page.locator('.xpm-stage'))
      const view = await boxOf(page.getByRole('region', { name: 'Запись к врачу' }))
      return (
        map.x >= view.x &&
        map.y >= view.y &&
        map.x + map.width <= view.x + view.width &&
        map.y + map.height <= view.y + view.height
      )
    })
    .toBe(true)
})

test('карта: перетаскивание двигает карту и ничего не выбирает, нажатие выбирает знак', async ({
  page,
}) => {
  const sign = page.getByRole('button', { name: /, 1$/ }).first()
  const start = await boxOf(sign)
  const x = start.x + start.width / 2
  const y = start.y + start.height / 2

  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 40, { steps: 4 })
  await page.mouse.up()
  const moved = await boxOf(sign)
  expect(Math.abs(moved.x - start.x - 60)).toBeLessThan(1.5)
  expect(Math.abs(moved.y - start.y - 40)).toBeLessThan(1.5)
  await expect(sign).toHaveAttribute('aria-pressed', 'false')

  await sign.click()
  await expect(sign).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(sign).toHaveAttribute('aria-pressed', 'false')
})

test('карта: доступность — axe с контрастом', async ({ page }) => {
  const { violations } = await new AxeBuilder({ page }).analyze()

  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(', ')}`),
  ).toEqual([])
})
