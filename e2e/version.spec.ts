import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test('лист версии: файлы изменили в обход кабинета — разница и перенос из файлов с подтверждением', async ({
  page,
  api,
}, testInfo) => {
  await api.scenario('stale')
  await page.goto(`${CLINIC}/version`)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Версия карты «Запись к врачу»' }),
  ).toBeVisible()
  await expect(page.getByText('Версию этой карты ещё не фиксировали')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Проверка карты' })).toContainText(
    'XPM-E07 точка 14',
  )
  const diff = page.getByRole('region', { name: 'Что изменилось в файлах' })
  await expect(diff.getByText('Появились симптомы · name')).toBeVisible()
  await expect(diff.getByText('Появились симптомы — по файлам')).toBeVisible()
  await expectAccessible(page, 'лист версии: разница файлов и кабинета')
  await page.screenshot({ path: testInfo.outputPath('version-diff.png') })

  await diff.getByRole('button', { name: 'Перенести из файлов' }).click()
  const dialog = page.getByRole('dialog', { name: 'Перенести изменения из файлов?' })
  await expect(dialog).toBeVisible()
  await expectAccessible(page, 'лист версии: окно переноса')
  await dialog.getByRole('button', { name: 'Перенести из файлов' }).click()

  await expect(page.getByText('Перенесено из файлов')).toBeVisible()
  await expect(diff).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('version-pulled.png') })
})
