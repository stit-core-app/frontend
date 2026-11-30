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

test('карта: настоящие размеры текстов — строки, знаки и линии не лежат друг на друге', async ({
  page,
}) => {
  const problems = await page.evaluate(() => {
    const range = document.createRange()
    // Строки текста и знак каждого узла и каждой подписи карты.
    const owners = [...document.querySelectorAll('.xpm-node, .xpm-text')].map((owner) => {
      const boxes = [...owner.querySelectorAll('.xpm-sign')].map((x) => x.getBoundingClientRect())
      const walker = document.createTreeWalker(owner, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        range.selectNodeContents(walker.currentNode)
        boxes.push(...range.getClientRects())
      }
      return { name: owner.textContent.slice(0, 40), boxes }
    })
    // Буквы — без верхней и нижней пятой строки: подпись ветки у ромба и подпись линии над блоком касаются
    // соседних строк полями, а не буквами.
    const meet = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 2 &&
      b.left < a.right - 2 &&
      a.top + a.height / 5 < b.bottom - b.height / 5 &&
      b.top + b.height / 5 < a.bottom - a.height / 5
    const texts = owners.flatMap(({ name, boxes }, index) =>
      owners
        .slice(index + 1)
        .filter((other) => boxes.some((box) => other.boxes.some((x) => meet(box, x))))
        .map((other) => `${name} × ${other.name}`),
    )
    const lines = [...document.querySelectorAll<SVGPathElement>('.xpm-line')].flatMap((line) => {
      const matrix = line.getScreenCTM()
      const length = line.getTotalLength()
      const points = Array.from({ length: Math.ceil(length * 4) }, (_, step) =>
        line.getPointAtLength(step / 4).matrixTransform(matrix ?? undefined),
      )
      return owners
        .filter(({ boxes }) =>
          boxes.some((box) =>
            points.some(
              ({ x, y }) =>
                box.left + 2 < x && x < box.right - 2 && box.top + 2 < y && y < box.bottom - 2,
            ),
          ),
        )
        .map(({ name }) => `линия × ${name}`)
    })
    return [...texts, ...lines]
  })

  expect(problems).toEqual([])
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
