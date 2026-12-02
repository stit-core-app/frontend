import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'

const CLINIC = '/projects/klinika/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('authenticated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

// Масштаб карты: рамки делятся на него, чтобы на экране держать размер.
const zoomOf = (page: Page) =>
  page.evaluate(() =>
    Number(
      getComputedStyle(document.querySelector('.xpm-stage') ?? document.body).getPropertyValue(
        '--map-z',
      ),
    ),
  )

// Карта на 100 %: ширину рамки браузер округляет до целых пикселей, при другом масштабе на экране она дробная.
async function atFullSize(page: Page) {
  await page.getByRole('region', { name: 'Запись к врачу' }).focus()
  await page.keyboard.press('+')
  await expect.poll(() => zoomOf(page)).toBe(1)
}

// Рамка и кольцо фокуса узла — знака вместе с подписью.
function marksOf(sign: Locator) {
  return sign.locator('xpath=..').evaluate((element) => {
    const frame = getComputedStyle(element)
    const ring = getComputedStyle(element, '::before')
    return {
      frame: `${frame.outlineWidth} ${frame.outlineStyle} ${frame.outlineColor}`,
      gap: frame.outlineOffset,
      ring: ring.content === 'none' ? 'нет' : `${ring.borderTopWidth} ${ring.borderTopColor}`,
      ringAt: ring.top,
    }
  })
}

test('знак: выбор — рамка 2 px вокруг знака с подписью, фокус — кольцо снаружи рамки выбора', async ({
  page,
}) => {
  await atFullSize(page)
  const sign = page.getByRole('button', { name: /, 1$/ }).first()

  await sign.click()
  await expect(sign).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(0, 0)
  expect(await marksOf(sign)).toEqual({
    frame: '2px solid rgb(226, 222, 213)',
    gap: '4px',
    ring: 'нет',
    ringAt: 'auto',
  })

  await page.getByRole('region', { name: 'Запись к врачу' }).focus()
  await page.keyboard.press('Tab')
  const focused = page.locator('.xpm-sign:focus-visible')
  await expect(focused).toHaveCount(1)
  expect(await marksOf(focused)).toMatchObject({ ring: '2px rgb(226, 222, 213)', ringAt: '-10px' })
})

test('каналы точки — плашками под именем: слово и значок, высота 0,72 d; раздела «Каналы» в блоке нет', async ({
  page,
}) => {
  await atFullSize(page)
  const sign = page.getByRole('button', { name: /, 6$/ })
  await expect(sign).toHaveAttribute('aria-description', 'Каналы: Сайт, СМС')

  const node = sign.locator('xpath=..')
  const chips = node.locator('.xpm-chip')
  await expect(chips).toHaveText(['Сайт', 'СМС'])
  const name = await node.locator('.xpm-name').boundingBox()
  const chip = await chips.first().boundingBox()
  if (!name || !chip) throw new Error('плашки нет на экране')
  expect(chip.height).toBeCloseTo(23.04, 1)
  expect(chip.y - (name.y + name.height)).toBeCloseTo(4.8, 0)
  await expect(page.locator('.xpm-stage .xpm-section-title', { hasText: /^Каналы$/ })).toHaveCount(
    0,
  )
})

test('знаки с клавиатуры: одна остановка Tab, стрелки ведут по знакам, Enter выбирает и снимает выбор', async ({
  page,
}) => {
  await page.getByRole('region', { name: 'Запись к врачу' }).focus()
  await page.keyboard.press('Tab')
  const focused = page.locator('.xpm-sign:focus')
  await expect(focused).toHaveAccessibleName(/, С1$/)

  await page.keyboard.press('ArrowRight')
  await expect(focused).toHaveAccessibleName(/, 1$/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`${CLINIC}/elements/point-1`)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(CLINIC)

  await page.keyboard.press('End')
  await expect(focused).not.toHaveAccessibleName(/, 1$/)
  await page.keyboard.press('Home')
  await expect(focused).toHaveAccessibleName(/, С1$/)
  await page.keyboard.press('Tab')
  await expect(page.locator('.xpm-sign:focus')).toHaveCount(0)
})

test('линия: полоса нажатия и подпись выбирают линию, адрес — её концы, у выбранной — контур выбора', async ({
  page,
}) => {
  await atFullSize(page)
  // У прямой линии рамка пути нулевой высоты, и Playwright считает полосу невидимой: нажатие — силой, в середину
  // линии; что полоса нажимается, проверяет адрес.
  const strip = (line: string) => page.locator('.xpm-hits').locator(`[data-line="${line}"]`)
  const label = (line: string) => page.locator(`.xpm-text[data-line="${line}"]`)
  await strip('1>Т1').click({ force: true })
  await expect(page).toHaveURL(/\/elements\/link-1%3E%D0%A21$/)
  await expect(page.locator('.xpm-paths .xpm-path-selected')).toHaveCount(1)

  await label('Т1>2').filter({ hasText: /^Да$/ }).click()
  await expect(page).toHaveURL(/\/elements\/link-%D0%A21%3E2$/)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(CLINIC)
  await expect(page.locator('.xpm-paths .xpm-path')).toHaveCount(0)
})
