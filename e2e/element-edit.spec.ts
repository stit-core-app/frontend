import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'
const SIGN = 'Точка «Выбор врача и времени»'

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
  await expect(page.getByRole('button', { name: 'Точка «Выбор врача»' })).toBeVisible()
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
  await expect(page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: SIGN })).toHaveCount(0)
})

test('соединение: второй узел нажатием, новая линия в панели и после перезагрузки', async ({
  page,
}) => {
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await panel.getByRole('button', { name: 'Ещё' }).click()
  await page.getByRole('menuitem', { name: 'Соединить' }).click()
  const mode = page.getByRole('status').filter({ hasText: 'Выберите второй узел' })
  await expect(mode).toBeVisible()
  await expect(page.getByRole('button', { name: SIGN })).toBeFocused()
  await expectAccessible(page, 'выбор второго узла')

  await page.getByRole('button', { name: 'Точка «Дозвон в клинику»' }).first().click()
  await expect(mode).toHaveCount(0)
  const lines = panel.getByRole('region', { name: /^Линии/ })
  await expect(lines.getByRole('button', { name: 'Точка «Дозвон в клинику»' })).toBeVisible()

  await page.reload()
  await expect(lines.getByRole('button', { name: 'Точка «Дозвон в клинику»' })).toBeVisible()
})

test('перенос с клавиатуры: дорожка ниже и Enter, точка у администратора и после перезагрузки', async ({
  page,
}) => {
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await panel.getByRole('button', { name: 'Ещё' }).click()
  await page.getByRole('menuitem', { name: 'Перенести' }).press('Enter')
  const move = 'Выберите дорожку и столбец: нажатием или стрелками и Enter'
  await expect(page.getByRole('button', { name: move })).toBeFocused()
  await expectAccessible(page, 'выбор нового места')

  // Первое место — у середины окна, в любой дорожке: сначала к верхней, потом на одну ниже.
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: move })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Открыть дорожку: Администратор' })).toBeVisible()

  await page.reload()
  await expect(panel.getByRole('button', { name: 'Открыть дорожку: Администратор' })).toBeVisible()
})

test('меню знака: правая кнопка мыши и Shift+F10 — те же пункты; «Удалить» у знака, фокус — на знак карты', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: /^Точка «Хочу к врачу!»$/ })
    .first()
    .click({ button: 'right' })
  const first = page.getByRole('menu', { name: 'Хочу к врачу!' })
  await expect(first).toBeVisible()
  await expect(first.getByRole('menuitem')).toHaveText(['Соединить', 'Перенести', 'Удалить'])
  await expect(first.getByRole('menuitem', { name: 'Соединить' })).toBeFocused()
  await expectAccessible(page, 'меню знака')
  await page.keyboard.press('Escape')
  await expect(first).toBeHidden()

  const sign = page.getByRole('button', { name: SIGN })
  await sign.focus()
  await page.keyboard.press('Shift+F10')
  await expect(page.getByRole('menu', { name: 'Выбор врача и времени' })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('toolbar', { name: SIGN }).getByRole('button', { name: 'Удалить' }).click()
  await expect(page.getByRole('button', { name: SIGN })).toHaveCount(0)
  await expect(page.locator('.xpm-sign:focus')).toHaveCount(1)
})

test('свойства выбором и переключателем: основание и «В разработке»; всё и после перезагрузки', async ({
  page,
}) => {
  const props = page
    .getByRole('complementary', { name: 'Элемент карты' })
    .getByRole('region', { name: 'Свойства' })
  const basis = props.getByRole('combobox', { name: 'Основание' })
  await expect(basis).toHaveText('Решение')
  await basis.click()
  await expect(page.getByRole('listbox', { name: 'Основание' })).toBeVisible()
  await expectAccessible(page, 'список «Основание» в свойствах')
  await page.getByRole('option', { name: 'Контакт' }).click()
  await expect(basis).toHaveText('Контакт')

  await props.getByRole('button', { name: 'Включить: В разработке' }).click()
  const wip = props.getByRole('switch', { name: 'В разработке' })
  await expect(wip).toBeChecked()
  await expect(wip).toBeFocused()
  await expectAccessible(page, 'переключатель «В разработке» в свойствах')

  await page.reload()
  await expect(props.getByRole('combobox', { name: 'Основание' })).toHaveText('Контакт')
  await expect(props.getByRole('switch', { name: 'В разработке' })).toBeChecked()
})

test('блок под точкой — полями: канал из списка, новое действие «+», пометка средства, снятый барьер; всё и после перезагрузки', async ({
  page,
}) => {
  const block = page
    .getByRole('complementary', { name: 'Элемент карты' })
    .getByRole('region', { name: 'Блок под точкой' })
  const actions = block.getByRole('textbox', { name: 'Действия', exact: true })
  const mark = block
    .getByRole('listitem')
    .filter({ has: page.getByRole('textbox', { name: 'Средства', exact: true }) })
    .getByRole('combobox', { name: 'Пометка' })
  const barriers = block.getByRole('textbox', { name: 'Что мешает' })
  await expect(actions).toHaveCount(3)
  await expect(barriers).toHaveCount(2)
  // «Действия» — по порядку с номером, как на карте; у новой строки — следующий номер.
  const steps = block.locator('ol li > span[aria-hidden="true"]')
  await expect(steps).toHaveText(['1.', '2.', '3.'])

  const channels = block.getByRole('combobox', { name: 'Каналы' })
  await channels.fill('теле')
  await channels.press('ArrowDown')
  await channels.press('Enter')
  const phone = block.getByRole('button', { name: 'Удалить из раздела: Телефон' })
  await expect(phone).toBeVisible()

  await block.getByRole('button', { name: 'Добавить действие' }).click()
  await expect(actions.last()).toBeFocused()
  await expect(steps).toHaveText(['1.', '2.', '3.', '4.'])
  await actions.last().fill('подтверждение по СМС')
  await actions.last().press('Enter')
  await expect(block.getByRole('button', { name: 'Добавить действие' })).toBeFocused()
  await expect(actions).toHaveCount(4)

  await mark.click()
  await expectAccessible(page, 'пометка средства в блоке под точкой')
  await page.getByRole('option', { name: 'Строим' }).click()
  await expect(mark).toHaveText('Строим')

  await block
    .getByRole('button', {
      name: 'Удалить барьер: «Не понимаю, к какому врачу идти с моей жалобой»',
    })
    .click()
  await expect(barriers).toHaveCount(1)

  await page.reload()
  await expect(phone).toBeVisible()
  await expect(actions.last()).toHaveValue('подтверждение по СМС')
  await expect(mark).toHaveText('Строим')
  await expect(barriers).toHaveCount(1)
})

test('снять линию: «Ещё» → «Удалить» в панели линии; узлы на месте, линии нет и после перезагрузки', async ({
  page,
}) => {
  const address = `${CLINIC}/elements/${encodeURIComponent('link-1>Т1')}`
  await page.goto(address)
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(
    panel.getByRole('heading', { level: 2, name: 'Хочу к врачу! → Запишусь на сайте?' }),
  ).toBeVisible()
  await panel.getByRole('button', { name: 'Ещё' }).click()
  await expect(page.getByRole('menu', { name: 'Хочу к врачу! → Запишусь на сайте?' })).toBeVisible()
  await expectAccessible(page, 'меню «Ещё» панели линии')

  await page.getByRole('menuitem', { name: 'Удалить' }).click()
  await expect(page).toHaveURL(CLINIC)
  await expect(page.getByRole('listitem').filter({ hasText: 'Линия удалена' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()).toBeVisible()

  await page.goto(address)
  await expect(
    panel.getByRole('heading', { level: 2, name: 'Элемента нет на карте' }),
  ).toBeVisible()
})
