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
