import type { Locator } from '@playwright/test'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

// Свободная точка области зоны: поверх области лежат знаки, линии и подписи, а нажатие нужно по самой области.
function freeSpot(area: Locator) {
  return area.evaluate((hit) => {
    const box = hit.getBoundingClientRect()
    for (let y = box.top + 4; y < box.bottom - 2; y += 6)
      for (let x = box.left + 4; x < box.right - 2; x += 6)
        if (document.elementFromPoint(x, y) === hit) return { x, y }
    return null
  })
}

test('серая зона и белое пятно нажимаются: зона выбрана, в адресе zone-<id>, справа её разбор', async ({
  page,
}, testInfo) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  const grey = map.getByRole('button', { name: /^Серая зона/ })
  const area = page.locator('.xpm-zone-hit[data-zone="z1"]')
  await grey.scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('zone-off.png') })

  const spot = await freeSpot(area)
  if (spot === null) throw new Error('у серой зоны нет свободной точки на экране')
  await page.mouse.click(spot.x, spot.y)

  await expect(page).toHaveURL(`${CLINIC}/elements/zone-z1`)
  await expect(grey).toHaveAttribute('aria-pressed', 'true')
  await expect(area).toHaveAttribute('data-on', 'true')
  await page.screenshot({ path: testInfo.outputPath('zone-on.png') })

  // Знак «?» белого пятна — для мыши: чтецу пятно называет подпись.
  await page.locator('.xpm-zone-btn[data-zone="z2"][aria-hidden="true"]').click()
  await expect(page).toHaveURL(`${CLINIC}/elements/zone-z2`)
  await expect(grey).toHaveAttribute('aria-pressed', 'false')
  await expect(map.getByRole('button', { name: /^Белое пятно/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await grey.click()
  await expect(page).toHaveURL(`${CLINIC}/elements/zone-z1`)
  // Esc по шагам: первый прячет разбор — зона выбрана, второй снимает выбор.
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(`${CLINIC}/elements/zone-z1`)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(CLINIC)
  await expect(grey).toHaveAttribute('aria-pressed', 'false')
})
