import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const MAP = '/projects/clinic/maps/zapis-k-vrachu'
const PAGE = `${MAP}/changes`

test('«Правки»: неразобранные правки списком, выбранная — в адресе и с разбором; axe с контрастом', async ({
  page,
  api,
}) => {
  // Правки агента без ответа — по запертым элементам карты.
  await api.scenario('locked')
  await page.goto(PAGE)

  await expect(
    page.getByRole('heading', { level: 1, name: 'Неразобранные правки: 2' }),
  ).toBeVisible()
  const options = page.getByRole('option')
  await expect(options).toHaveCount(2)
  await expectAccessible(page, PAGE)

  await options.first().click()
  await expect(page).toHaveURL(/[?&]panel=1(&|$)/)
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { level: 2, name: 'Правка 1' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Открыть на карте' })).toHaveAttribute(
    'href',
    `${MAP}/elements/point-3`,
  )
  await expectAccessible(page, `${PAGE}?panel=1`)
})
