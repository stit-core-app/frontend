import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'
const SIGN = 'Выбор врача и времени, 2'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(`${CLINIC}/elements/point-2`)
  // Сама панель — рамка без размера, видно её содержимое: ждём поле имени.
  await expect(
    page
      .getByRole('complementary', { name: 'Элемент карты' })
      .getByRole('textbox', { name: 'Имя точки' }),
  ).toBeVisible()
})

test('имя и уточнение — полями панели: Enter и уход из поля пишут, пустое уточнение — плашка; всё и после перезагрузки', async ({
  page,
}) => {
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  const name = panel.getByRole('textbox', { name: 'Имя точки' })
  await expect(name).toHaveValue('Выбор врача и времени')
  await expectAccessible(page, 'панель точки с полями')

  await name.fill('Выбор врача')
  await name.press('Enter')
  await expect(page.getByRole('button', { name: 'Выбор врача, 2' })).toBeVisible()
  await expect(page.getByRole('banner').getByText(/^Записано в \d\d:\d\d$/)).toBeVisible()

  const props = panel.getByRole('region', { name: 'Свойства' })
  const note = props.getByRole('textbox', { name: 'Уточнение' })
  await expect(note).toHaveValue('Расписание открыто на две недели вперёд')
  await note.fill('')
  // Уход из поля — без Tab: плашка под фокусом с клавиатуры показала бы подсказку вне ориентиров страницы.
  await note.blur()
  const fill = props.getByRole('button', { name: 'Заполнить: Уточнение' })
  await expect(fill).toBeVisible()
  await expectAccessible(page, '«Не заполнено» в свойствах')

  await page.reload()
  await expect(panel.getByRole('textbox', { name: 'Имя точки' })).toHaveValue('Выбор врача')
  await expect(props.getByRole('button', { name: 'Заполнить: Уточнение' })).toBeVisible()
})

test('«Ещё» → «Удалить»: точки нет, панель ушла; «Отменить» в уведомлении возвращает её и после перезагрузки', async ({
  page,
}) => {
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await panel.getByRole('button', { name: 'Ещё' }).click()
  await expect(page.getByRole('menu', { name: 'Выбор врача и времени' })).toBeVisible()
  await expectAccessible(page, 'меню «Ещё» панели точки')

  await page.getByRole('menuitem', { name: 'Удалить' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: SIGN })).toHaveCount(0)
  const toast = page.getByRole('listitem').filter({ hasText: 'Точка удалена' })
  await expect(toast).toBeVisible()
  await expectAccessible(page, 'уведомление об удалении точки')

  await toast.getByRole('button', { name: 'Отменить' }).click()
  await expect(page.getByRole('button', { name: SIGN })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: SIGN })).toBeVisible()
})

test('Delete удаляет выбранную точку без окна; после перезагрузки её нет', async ({ page }) => {
  await page
    .getByRole('complementary', { name: 'Элемент карты' })
    .getByRole('button', { name: 'Ещё' })
    .focus()
  await page.keyboard.press('Delete')

  await expect(page).toHaveURL(CLINIC)
  await expect(page.getByRole('button', { name: SIGN })).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: 'Точка удалена' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Хочу к врачу!, 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: SIGN })).toHaveCount(0)
})
