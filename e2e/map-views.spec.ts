import type { Locator, Page } from '@playwright/test'
import { expectAccessible } from './a11y'
import { detailsAtStart, expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('элемента нет на экране')
  return box
}

const tool = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('button', { name })

test('описание карты справа: подпись и значение рядом, в узкой панели — подпись над значением', async ({
  page,
}) => {
  await tool(page, 'Описание карты').click()
  const summary = page.getByRole('complementary', { name: 'Описание карты' })
  await expect(summary.getByRole('heading', { level: 3, name: 'Запись к врачу' })).toBeVisible()
  const term = summary.getByRole('term').filter({ hasText: 'Модальность' })
  const value = summary.getByRole('definition').filter({ hasText: 'как есть' })
  // Рядом: значение правее подписи, на её строке.
  const side = async () => {
    const [label, text] = [await boxOf(term), await boxOf(value)]
    return text.x > label.x + label.width && text.y < label.y + label.height
  }
  await expect.poll(side).toBe(true)

  await summary.getByRole('separator', { name: 'Ширина панели' }).focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await boxOf(summary.locator('> div'))).width).toBe(320)
  const [label, text] = [await boxOf(term), await boxOf(value)]
  expect(text.y).toBeGreaterThanOrEqual(label.y + label.height)
  expect(text.x).toBe(label.x)

  await expectAccessible(page, 'описание карты')
})

test('на карте номеров нет: узлы — по имени, без номера точки и кода события и триггера, в любом виде', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  const numbered = async () =>
    (await map.locator('.xpm-name').allTextContents()).filter((name) => /,\s*[СТ]?\d/u.test(name))
  await expect(page.locator('.xpm-stage .xpm-block')).toHaveCount(0)
  await expect(map.locator('.xpm-name').filter({ hasText: /^Появились симптомы$/ })).toHaveCount(1)
  expect(await numbered()).toEqual([])

  await page.getByRole('button', { name: 'Подробности' }).click()
  await expect(page.locator('.xpm-stage .xpm-block').first()).toBeVisible()
  expect(await numbered()).toEqual([])
})

test('без подробностей у плашек — тихие знаки «Вход» и «Выход»; у выбранной точки каналы горят', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  const quiet = map.locator('.xpm-chip[data-quiet]')
  const lit = map.locator('.xpm-chip[data-side]:not([data-quiet])')
  await expect(quiet.first()).toBeVisible()
  await expect(lit).toHaveCount(0)
  await expectAccessible(page, 'карта без подробностей с тихими знаками')

  await map.getByRole('button', { name: 'Точка «Подтверждение записи»' }).click()
  await expect(lit.first()).toBeVisible()
})

test('полоса этапов: подписи этапов читаются — полосы нет; ушли за верх окна или мелкие — имена у верха окна', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  await detailsAtStart(page)
  const layer = page.locator('.xpm-stages')
  // Границы — у четырёх этапов из пяти: первый начинается у края карты.
  await expect(layer.locator('.xpm-stage-edge')).toHaveCount(4)
  await expect(layer).not.toHaveAttribute('data-on')

  const box = await boxOf(map)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 400)
  await expect(layer).toHaveAttribute('data-on', 'true')
  const named = layer.locator('.xpm-stage-cut[data-show][data-fit] .xpm-stage-cut-name')
  await expect(named.first()).toHaveAttribute('data-name', 'Обращение')
  // Полоса держится у верха окна.
  expect(Math.abs((await boxOf(layer.locator('.xpm-stage-band'))).y - box.y)).toBeLessThan(1)
  await expectAccessible(page, 'карта с полосой этапов')

  await page.mouse.wheel(0, -400)
  await expect(layer).not.toHaveAttribute('data-on')
  // На 25 % подпись этапа мельче 10 px: полоса видна и у верха карты.
  await map.focus()
  await page.keyboard.press('-')
  await page.keyboard.press('-')
  await expect(
    page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('status'),
  ).toHaveText('25 %')
  await expect(layer).toHaveAttribute('data-on', 'true')
})

test('срез момента: у выбранного знака столбец полосой, знаки столбца — в кольце с подписью связи, этап — в полосе', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  // Окно шире: знак и подписи у его колец — левее панели элемента, она откроется справа.
  await page.setViewportSize({ width: 1680, height: 720 })
  await detailsAtStart(page)
  const sign = map.getByRole('button', { name: 'Точка «Дозвон в клинику»' })
  await sign.click()
  const slice = page.locator('.xpm-slice')
  const kinds = () =>
    slice
      .locator('.xpm-slice-ring')
      .evaluateAll((rings) => rings.map((ring) => ring.getAttribute('data-kind')))
  // Дозвон — встреча с администратором: тот же момент, сплошное кольцо и подпись у него.
  await expect.poll(kinds).toContain('strong')
  expect((await kinds()).filter((kind) => kind === 'sel')).toHaveLength(1)
  // у кольца — краткая строка; та же строка у чтеца — вне экрана
  await expect(
    slice.locator('.xpm-slice-note[data-placed]').filter({ hasText: 'одновременно — встреча' }),
  ).toBeVisible()
  await expect(page.locator('.xpm-stage-cut[data-slice] .xpm-stage-cut-name')).toHaveAttribute(
    'data-name',
    'Запись',
  )
  await expectAccessible(page, 'карта со срезом момента')

  await sign.click()
  await expect(slice).toHaveCount(0)
})

test('разбор зоны по адресу: справа — «Что разобрать», на карте — рамка с ярлыком; «К следующей зоне», «×» снимает выбор', async ({
  page,
}) => {
  await page.goto(`${CLINIC}/elements/zone-z1`)
  const review = page.getByRole('complementary', { name: 'Что разобрать' })
  await expect(
    review.getByRole('heading', {
      level: 3,
      name: /^Серая зона, от «Сверка результатов» до «Разбор результатов»$/,
    }),
  ).toBeVisible()
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  await expect(map.getByText('Серая зона · 1 из 2')).toBeInViewport()
  await expectAccessible(page, 'разбор зоны')

  await review.getByRole('button', { name: 'К следующей зоне' }).click()
  await expect(page).toHaveURL(`${CLINIC}/elements/zone-z2`)
  await expect(map.getByText('Белое пятно · 2 из 2')).toBeInViewport()
  await map.getByRole('button', { name: 'Снять подсветку' }).click()
  await expect(page).toHaveURL(CLINIC)
  await expect(review).toHaveCount(0)
})

test('коридор: нажатие полосы открывает его панель, событие внутри — ссылка в панель события', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  const band = map.getByRole('button', {
    name: 'Коридор от «Запись создана» до «Пациент пришёл»',
    exact: true,
  })
  // Кнопка полосы пропускает нажатие к знакам на ней, нажимаются куски между ними.
  await band.locator('.xpm-corridor-part').first().click()
  await expect(page).toHaveURL(`${CLINIC}/elements/corridor-k1`)
  await expect(band).toHaveAttribute('aria-pressed', 'true')
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(
    panel.getByRole('heading', { level: 2, name: 'от «Запись создана» до «Пациент пришёл»' }),
  ).toBeVisible()
  await expectAccessible(page, 'панель коридора')

  await panel.getByRole('button', { name: 'Запись отменена', exact: true }).click()
  await expect(page).toHaveURL(/\/elements\/event-/)
  await expect(band).toHaveAttribute('aria-pressed', 'false')
})

test('легенда справа: плашка канала и свои знаки на листе, клавиши; Esc закрывает, фокус — на иконке', async ({
  page,
}) => {
  await tool(page, 'Легенда').click()
  const legend = page.getByRole('complementary', { name: 'Легенда' })
  await expect(legend.getByRole('heading', { level: 3, name: 'Клавиши' })).toBeVisible()
  await expect(legend.getByRole('term').filter({ hasText: 'Сайт' })).toHaveCount(6)
  await expect(legend.getByText('канал точки')).toBeVisible()
  await expect(legend.getByText('платная услуга вне полиса ОМС')).toBeVisible()
  await expect(legend.locator('kbd')).toHaveText([
    'Стрелки',
    'Enter',
    'Esc',
    '+',
    '−',
    '0',
    'Tab',
    'стрелки',
  ])
  await expectAccessible(page, 'легенда')

  await legend.getByRole('separator', { name: 'Ширина панели' }).focus()
  await page.keyboard.press('Escape')
  await expect(legend).toHaveCount(0)
  await expect(tool(page, 'Легенда')).toBeFocused()
})

test('островок: правка, сведения, движение; лупа и «/» — поиск по карте, строка ведёт к элементу; Esc — по шагам', async ({
  page,
}) => {
  const island = page.getByRole('toolbar', { name: 'Инструменты карты' })
  const groups = island.getByRole('group')
  await expect(groups).toHaveCount(3)
  const names = (at: number) =>
    groups
      .nth(at)
      .getByRole('button')
      .evaluateAll((list) => list.map((button) => button.getAttribute('aria-label')))
  expect(await names(0)).toEqual(['Добавить', 'Отменить'])
  expect(await names(1)).toEqual([
    'Открытые комментарии: 3',
    'Что разобрать. Правки: 2, находки: 4, зоны и пятна: 2',
    'Описание карты',
    'Легенда',
  ])
  expect(await names(2)).toEqual(['Поиск по карте', 'Подробности', 'Вся карта', 'Только карта'])
  await expect(island.getByRole('button', { name: 'Отменить' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )

  const map = page.getByRole('region', { name: 'Запись к врачу' })
  await map.focus()
  await page.keyboard.press('/')
  const field = page.getByRole('searchbox', { name: 'Найти на карте' })
  await expect(field).toBeFocused()
  await field.fill('дозвон')
  const search = page.getByRole('complementary', { name: 'Поиск по карте' })
  await expect(search.getByRole('status')).toHaveText(/^Нашлось: \d+$/)
  await expectAccessible(page, 'поиск по карте')

  await search.getByRole('button', { name: /^Дозвон в клинику/ }).click()
  await expect(page).toHaveURL(/\/elements\/point-3$/)
  await expect(
    page.getByRole('complementary', { name: 'Элемент карты' }).getByRole('heading', { level: 2 }),
  ).toBeVisible()

  // Первый Esc прячет панель — выбор и срез остаются, второй снимает выбор.
  await map.focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^Показать панель/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect(page).toHaveURL(/\/elements\/point-3$/)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/maps\/zapis-k-vrachu$/)
})

test('«Только карта»: шапка и разделы уходят, лист — во всё окно, карта и островок стоят; Esc возвращает оболочку', async ({
  page,
}) => {
  const island = page.getByRole('toolbar', { name: 'Инструменты карты' })
  const only = island.getByRole('button', { name: 'Только карта' })
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  const sign = map.getByRole('button', { name: 'Точка «Дозвон в клинику»' })
  const [signAt, islandAt] = [await boxOf(sign), await boxOf(island)]
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1

  await only.click()
  await expect(only).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('banner')).toBeHidden()
  await expect.poll(async () => (await boxOf(map)).x).toBeLessThan(1)
  expect(near(await boxOf(sign), signAt)).toBe(true)
  expect(near(await boxOf(island), islandAt)).toBe(true)
  await expectAccessible(page, 'только карта')

  await map.focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(only).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(async () => near(await boxOf(sign), signAt)).toBe(true)
  expect(near(await boxOf(island), islandAt)).toBe(true)
})

test('панель справа: окно карты ужимается до неё, знак выходит из-под неё; спрятали — окно во всю ширину; узко — сведения в «Ещё»', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 })
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  const sign = map.getByRole('button', { name: 'Точка «Дозвон в клинику»' })
  // Знак — у правого края окна, там, где встанет панель.
  const [view, mark] = await Promise.all([boxOf(map), boxOf(sign)])
  await map.evaluate(
    (node, dx) => {
      node.scrollLeft += dx
    },
    mark.x + mark.width - (view.x + view.width - 120),
  )
  await sign.click()
  // Тело панели — то, на что указывает «Скрыть панель»: у самой aside рамки нет.
  const hide = page.getByRole('button', { name: 'Скрыть панель' })
  const body = page.locator(`[id="${await hide.getAttribute('aria-controls')}"]`)
  await expect(async () => {
    const [frame, side, moved] = await Promise.all([boxOf(map), boxOf(body), boxOf(sign)])
    expect(Math.abs(frame.x + frame.width - side.x)).toBeLessThanOrEqual(1)
    expect(moved.x + moved.width).toBeLessThanOrEqual(side.x - 24 + 1)
  }).toPass()
  // Плашка «Каналы» — левее того, что занимает правый край, с просветом 8: открытой панели, потом язычка.
  const chip = page.getByRole('button', { name: 'Выделить узлы по каналам' })
  const before = async (left: number) => {
    const plate = await boxOf(chip)
    expect(Math.abs(left - (plate.x + plate.width) - 8)).toBeLessThanOrEqual(1)
  }
  await expect(async () => before((await boxOf(body)).x)).toPass()

  const height = (await boxOf(hide)).y
  await hide.click()
  const main = await boxOf(page.getByRole('main'))
  const full = await boxOf(map)
  expect(Math.abs(full.x + full.width - (main.x + main.width))).toBeLessThanOrEqual(1)
  // Спрятанная панель — язычок: вплотную к правому краю окна карты, на высоте «Скрыть панель», без тени.
  const show = page.getByRole('button', { name: /^Показать панель/ })
  const tab = await boxOf(show)
  expect(Math.abs(tab.x + tab.width - (main.x + main.width))).toBeLessThanOrEqual(1)
  expect(Math.abs(tab.y - height)).toBeLessThanOrEqual(1)
  await expect(show).toHaveCSS('box-shadow', 'none')
  await expect(() => before(tab.x)).toPass()

  // Узко: окно 1024, панель разделов развёрнута, панель справа — во всю ширину 560.
  await show.click()
  await page.setViewportSize({ width: 1024, height: 720 })
  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  await page.getByRole('separator', { name: 'Ширина панели' }).focus()
  await page.keyboard.press('End')
  const island = page.getByRole('toolbar', { name: 'Инструменты карты' })
  await expect(island.getByRole('button', { name: 'Легенда', exact: true })).toHaveCount(0)
  await island.getByRole('button', { name: /^Ещё: / }).click()
  await expectAccessible(page, 'меню «Ещё» островка')
  await page.getByRole('menuitemcheckbox', { name: 'Легенда' }).click()
  await expect(
    page.getByRole('complementary', { name: 'Легенда' }).getByRole('heading', { name: 'Клавиши' }),
  ).toBeVisible()
  await expect(page.getByRole('menu')).toHaveCount(0)
})

// Табличка с легендой — на листе под последней дорожкой: кнопки «Описание карты» и «Легенда» в окне карты.
function sheetFoot(page: Page) {
  const frame = page.getByRole('region', { name: 'Запись к врачу' })
  return {
    stage: frame.locator('.xpm-stage'),
    lane: frame.locator('.xpm-lane').last(),
    table: frame.getByRole('button', { name: 'Описание карты' }),
    legend: frame.getByRole('button', { name: 'Легенда' }),
  }
}

test('табличка и легенда под картой: под последней дорожкой у левого края, в обоих видах; «Вся карта» берёт их', async ({
  page,
}) => {
  const { stage, lane, table, legend } = sheetFoot(page)
  const under = async () => {
    const [box, last, sheet, right] = [
      await boxOf(table),
      await boxOf(lane),
      await boxOf(stage),
      await boxOf(legend),
    ]
    return [
      box.y > last.y + last.height,
      Math.abs(box.x - sheet.x) < 1,
      right.x > box.x + box.width,
      Math.abs(right.y - box.y) < 1,
    ]
  }
  const all = [true, true, true, true]

  await tool(page, 'Вся карта').click()
  await expect(table).toBeInViewport()
  await expect(legend).toBeInViewport()
  await expect.poll(under).toEqual(all)

  const details = page.getByRole('button', { name: 'Подробности' })
  await details.click()
  await expect(details).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(under).toEqual(all)
  await details.click()
  await expect(details).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(under).toEqual(all)
})

test('легенда под картой: смысл у всех групп — с одной вертикали, плашки не наезжают на смысл; нажатие открывает виды', async ({
  page,
}) => {
  const { table, legend } = sheetFoot(page)
  await legend.scrollIntoViewIfNeeded()
  const tableBox = table.locator('xpath=..')
  const fieldOverflows = await tableBox.locator('.xpm-foot-field').evaluateAll((items) =>
    items.map((item) => {
      const dt = item.querySelector('dt')
      const dd = item.querySelector('dd')
      return {
        text: dt?.textContent ?? '',
        overflow: (dt?.scrollWidth ?? 0) - (dt?.clientWidth ?? 0),
        gap: (dd?.getBoundingClientRect().left ?? 0) - (dt?.getBoundingClientRect().right ?? 0),
      }
    }),
  )
  expect(fieldOverflows.length).toBeGreaterThan(0)
  for (const field of fieldOverflows) {
    expect(field.overflow, `${field.text}: подпись не выходит за колонку`).toBeLessThanOrEqual(1)
    expect(field.gap, `${field.text}: зазор до значения`).toBeGreaterThan(4)
  }
  const sheet = legend.locator('xpath=..')
  // Левый край смысла первой строки каждой группы; у каждой строки — от образца до смысла и от содержимого образца.
  const lefts = await sheet
    .locator('dl')
    .evaluateAll((groups) =>
      groups.map((group) => group.querySelector('dd')?.getBoundingClientRect().left ?? Number.NaN),
    )
  expect(lefts.length).toBeGreaterThan(3)
  expect(new Set(lefts.map((left) => left.toFixed(1))).size).toBe(1)
  const rows = await sheet.locator('dl dd').evaluateAll((items) =>
    items.map((dd) => {
      const dt = dd.previousElementSibling
      const left = dd.getBoundingClientRect().left
      const ends = [...(dt?.children ?? [])].map((child) => child.getBoundingClientRect().right)
      return {
        text: dd.textContent,
        gap: left - (dt?.getBoundingClientRect().right ?? Number.NaN),
        free: left - Math.max(...ends),
      }
    }),
  )
  const [first] = rows
  expect(first).toBeDefined()
  for (const row of rows) {
    expect(Math.abs(row.gap - (first?.gap ?? 0)), `${row.text}: промежуток до смысла`).toBeLessThan(
      0.5,
    )
    expect(row.free, `${row.text}: образец не наезжает на смысл`).toBeGreaterThan(0)
  }
  expect(rows.map(({ text }) => text)).toContain('знак входа или выхода')
  expect(rows.map(({ text }) => text)).toContain('временная плашка')

  // Легенда — первой: открытая панель справа закрыла бы её край; табличка у левого края видна и с панелью.
  await legend.click()
  const view = page.getByRole('complementary', { name: 'Легенда' })
  await expect(view.getByRole('heading', { level: 3, name: 'Клавиши' })).toBeVisible()
  await expect(legend).toHaveAttribute('aria-expanded', 'true')
  await table.click()
  await expect(
    page
      .getByRole('complementary', { name: 'Описание карты' })
      .getByRole('heading', { level: 3, name: 'Запись к врачу' }),
  ).toBeVisible()
  await expect(table).toHaveAttribute('aria-expanded', 'true')
  await expectAccessible(page, 'табличка и легенда под картой')

  await page.getByRole('link', { name: 'Версия карты' }).click()
  await expect(page).toHaveURL(/\/version$/)
})

test('легенда справа: колонка образцов одна на все группы — смысл с одной вертикали, временная плашка в строку', async ({
  page,
}) => {
  await tool(page, 'Легенда').click()
  const sheet = page
    .getByRole('complementary', { name: 'Легенда' })
    .getByRole('region', { name: 'Легенда' })
  const lefts = await sheet
    .locator('dl')
    .evaluateAll((groups) =>
      groups.map((group) => group.querySelector('dd')?.getBoundingClientRect().left ?? Number.NaN),
    )
  expect(lefts.length).toBeGreaterThan(2)
  expect(new Set(lefts.map((left) => left.toFixed(1))).size).toBe(1)
  const gap = await sheet
    .getByText('временная плашка')
    .evaluate(
      (dd) =>
        dd.getBoundingClientRect().left -
        (dd.previousElementSibling?.getBoundingClientRect().right ?? Number.NaN),
    )
  expect(gap).toBeCloseTo(8, 0)
  await expect(sheet.getByText('знак входа или выхода')).toBeVisible()
})
