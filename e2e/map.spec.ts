import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { z } from 'zod'
import { db } from '../src/shared/api/mock/db'
import { contentOf } from '../src/shared/api/mock/handlers/maps'
import { detailsAtStart, expect, settled, test } from './fixtures'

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

// Перетаскивание карты за знак: нажали посередине знака, сдвинули, отпустили.
async function drag(page: Page, sign: Locator, dx: number, dy: number) {
  const start = await boxOf(sign)
  const x = start.x + start.width / 2
  const y = start.y + start.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
  await page.mouse.up()
}

// Что на карте лежит друг на друге: строки текста, знаки и линии.
const problemsOf = (page: Page) =>
  page.evaluate(() => {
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

test('вход на карту: общий вид от начала карты, над ним подсказка; «×» убирает её насовсем, карта на месте', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  const details = page.getByRole('button', { name: 'Подробности' })
  const hint = map.getByRole('note')
  await expect(details).toHaveAttribute('aria-pressed', 'false')
  await expect(hint).toContainText('Наведите на точку — появится карточка с тем, что под ней')
  await expect(hint).toContainText('Наведите на линию — подсветятся знаки на её концах')
  await expect(hint).toContainText('Ctrl+Q — подробности под всеми точками')
  // начало карты — у левого края окна с полем 24, подсказка — над её углом, через 12 над картой
  const [view, stage, note] = [
    await boxOf(map),
    await boxOf(page.locator('.xpm-stage')),
    await boxOf(hint),
  ]
  expect(Math.abs(stage.x - view.x - 24)).toBeLessThan(1.5)
  expect(Math.abs(note.y - view.y - 24)).toBeLessThan(1.5)
  // имена дорожек в столбце читаются — ярлычков у края окна нет
  await expect(page.locator('.xpm-lane-tag[data-on]')).toHaveCount(0)
  expect(Math.abs(note.x - stage.x)).toBeLessThan(1.5)
  expect(Math.abs(stage.y - note.y - note.height - 12)).toBeLessThan(1.5)

  await hint.getByRole('button', { name: 'Закрыть подсказку' }).click()
  await expect(hint).toHaveCount(0)
  const still = await boxOf(page.locator('.xpm-stage'))
  expect([still.x, still.y]).toEqual([stage.x, stage.y])

  await page.reload()
  await expect(map).toBeVisible()
  await expect(details).toHaveAttribute('aria-pressed', 'false')
  await expect(map.getByRole('note')).toHaveCount(0)

  await page.goto(`${CLINIC}/elements/point-1`)
  await expect(map.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()).toBeVisible()
  await expect(details).toHaveAttribute('aria-pressed', 'false')
})

test('карта: настоящие размеры текстов — строки, знаки и линии не лежат друг на друге', async ({
  page,
}) => {
  expect(await problemsOf(page)).toEqual([])
  await expect(page.getByText('Этим линиям на карте нет места')).toHaveCount(0)
})

test('карта без подробностей: «Подробности» и Alt+Q меняют вид; строки, знаки и линии не лежат друг на друге', async ({
  page,
}) => {
  const details = page.getByRole('button', { name: 'Подробности' })
  await expect(details).toHaveAttribute('aria-pressed', 'false')
  await details.click()
  await expect(details).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.xpm-stage .xpm-block').first()).toBeVisible()

  await page.keyboard.press('Alt+KeyQ')
  await expect(details).toHaveAttribute('aria-pressed', 'false')
  // места сверяются, когда знаки доехали
  await expect(page.locator('.xpm-map')).not.toHaveAttribute('data-fold')
  await expect(page.locator('.xpm-stage .xpm-block')).toHaveCount(0)
  expect(await problemsOf(page)).toEqual([])
  await expect(page.getByText('Этим линиям на карте нет места')).toHaveCount(0)
})

test('смена вида плавная: знаки переезжают, прежний вид гаснет; при сокращённом движении — сразу', async ({
  page,
}) => {
  const details = page.getByRole('button', { name: 'Подробности' })
  // В каждом кадре — место последнего знака карты, а в body — смена data-fold листа.
  await page.evaluate(() => {
    const map = document.querySelector('.xpm-map')
    const sign = [...document.querySelectorAll('.xpm-sign')].at(-1)
    const { dataset } = document.body
    dataset.folds = ''
    dataset.path = ''
    if (!map || !sign) return
    new MutationObserver(() => {
      dataset.folds += map.getAttribute('data-fold') ?? '·'
    }).observe(map, { attributeFilter: ['data-fold'] })
    const track = () => {
      const { x, y } = sign.getBoundingClientRect()
      dataset.path += `${Math.round(x)},${Math.round(y)} `
      if (dataset.folds !== 'a·') requestAnimationFrame(track)
    }
    requestAnimationFrame(track)
  })

  await details.click()
  await expect(page.locator('body')).toHaveAttribute('data-folds', 'a·')
  const path = ((await page.locator('body').getAttribute('data-path')) ?? '').trim().split(' ')
  // начало, конец и места между ними: знак ехал, а не прыгнул
  expect(new Set(path).size).toBeGreaterThanOrEqual(3)
  await expect(page.locator('.xpm-ghost > *')).toHaveCount(0)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await details.click()
  await expect(details).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('body')).toHaveAttribute('data-folds', 'a·')
  await expect(page.locator('.xpm-ghost > *')).toHaveCount(0)
})

test('смена вида: первое включение подробностей — 75 %; общий вид встаёт выше островка; подробности вернули — масштаб прежний', async ({
  page,
}) => {
  const tools = page.getByRole('toolbar', { name: 'Инструменты карты' })
  const scale = tools.getByRole('status')
  const details = page.getByRole('button', { name: 'Подробности' })
  await page.getByRole('region', { name: 'Запись к врачу' }).focus()
  // Клавиша — шаблоном: в кавычках noSecrets принимает её за ключ.
  await page.keyboard.press(`Control+KeyQ`)
  await expect(details).toHaveAttribute('aria-pressed', 'true')
  await expect(scale).toHaveText('75 %')

  await details.click()
  await expect(details).toHaveAttribute('aria-pressed', 'false')
  const island = await boxOf(tools)
  await expect
    .poll(async () => {
      const map = await boxOf(page.locator('.xpm-stage'))
      return map.y + map.height <= island.y
    })
    .toBe(true)

  await details.click()
  await expect(details).toHaveAttribute('aria-pressed', 'true')
  await expect(scale).toHaveText('75 %')
})

test('ярлычки дорожек: столбец имён ушёл за левый край — имена дорожек у края окна; нажатие выбирает дорожку', async ({
  page,
}) => {
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  await detailsAtStart(page)
  // ярлычок первой дорожки: её имя у верха карты видно
  const first = page.locator('.xpm-lane-tag').first()
  await expect(first).not.toHaveAttribute('data-on')

  await map.evaluate((frame) => frame.scrollBy(400, 0))
  await expect(first).toHaveAttribute('data-on')
  await expect(first).toBeVisible()
  const [tag, view] = [await boxOf(first), await boxOf(map)]
  expect(Math.abs(tag.x - view.x)).toBeLessThan(1.5)

  await map.evaluate((frame) => frame.scrollBy(-400, 0))
  await expect(first).not.toHaveAttribute('data-on')

  await map.evaluate((frame) => frame.scrollBy(400, 0))
  await first.click()
  await expect(page).toHaveURL(/\/elements\/lane-/)
})

test('длинное имя роли переносится без многоточия, слово без пробелов тоже рвётся; дорожка растёт под имя', async ({
  page,
}) => {
  const row = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
  if (!row) throw new Error('карты нет')
  // слово без пробелов шире столбца имён и ещё несколько слов
  const long = `${'Опекун'.repeat(9)} пациента и администратор клиники`
  const content = JSON.stringify(contentOf(db, row)).replace('"name":"Пациент"', `"name":"${long}"`)
  db.map.update({ where: { id: { equals: row.id } }, data: { content } })
  await page.reload()

  const lanes = page
    .getByRole('region', { name: 'Запись к врачу' })
    .getByRole('list', { name: 'Дорожки' })
  const name = lanes.getByRole('button', { name: long })
  await expect(name).toBeVisible()
  const [box, cell] = [await boxOf(name), await boxOf(lanes.getByRole('listitem').first())]
  expect(box.height).toBeGreaterThan(40)
  expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  expect(box.y + box.height).toBeLessThanOrEqual(cell.y + cell.height)
})

test('карта: масштаб колесом и клавишами, на островке — «Вся карта»', async ({ page }) => {
  const sign = page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()
  const scale = page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('status')
  await detailsAtStart(page)
  await expect(scale).toHaveText('75 %')
  await expect(page.getByRole('button', { name: 'Приблизить' })).toHaveCount(0)
  const start = await boxOf(sign)

  await page.getByRole('region', { name: 'Запись к врачу' }).focus()
  await page.keyboard.press('+')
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

  const whole = async () => {
    const map = await boxOf(page.locator('.xpm-stage'))
    const view = await boxOf(page.getByRole('region', { name: 'Запись к врачу' }))
    return (
      map.x >= view.x &&
      map.y >= view.y &&
      map.x + map.width <= view.x + view.width &&
      map.y + map.height <= view.y + view.height
    )
  }
  // 0 — то же, что «Вся карта»: карта целиком в окне.
  await sign.focus()
  await page.keyboard.press('0')
  await expect.poll(whole).toBe(true)

  await page.keyboard.press('+')
  await expect.poll(whole).toBe(false)
  await page.getByRole('button', { name: 'Вся карта' }).click()
  await expect.poll(whole).toBe(true)
})

test('карта: с панелью справа «Вся карта» и островок — в видимой части левее панели', async ({
  page,
}) => {
  await detailsAtStart(page)
  await page
    .getByRole('button', { name: /^Точка «Хочу к врачу!»$/ })
    .first()
    .click()
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(panel.getByRole('heading', { level: 2 })).toBeVisible()
  // Окно карты ужимается до панели, когда она доехала: мерка — весь лист, его не ужимает.
  const view = await boxOf(page.getByRole('main'))
  // Панель выезжает справа: её край меряется, когда она встала на место.
  const edge = view.x + view.width - 360
  await expect.poll(async () => (await boxOf(panel.locator('> div'))).x).toBe(edge)

  await page.getByRole('button', { name: 'Вся карта' }).click()
  const island = await boxOf(page.getByRole('toolbar', { name: 'Инструменты карты' }))
  await expect
    .poll(async () => {
      const map = await boxOf(page.locator('.xpm-stage'))
      return map.x >= view.x && map.x + map.width <= edge && map.y + map.height <= island.y
    })
    .toBe(true)
  await expect
    .poll(async () => {
      const island = await boxOf(page.getByRole('toolbar', { name: 'Инструменты карты' }))
      return Math.abs(island.x + island.width / 2 - (view.x + edge) / 2)
    })
    .toBeLessThan(1.5)
})

test('карта: перетаскивание двигает карту и ничего не выбирает, нажатие выбирает знак', async ({
  page,
}) => {
  const sign = page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()
  const start = await boxOf(sign)

  await drag(page, sign, 60, 40)
  const moved = await boxOf(sign)
  expect(Math.abs(moved.x - start.x - 60)).toBeLessThan(1.5)
  expect(Math.abs(moved.y - start.y - 40)).toBeLessThan(1.5)
  await expect(sign).toHaveAttribute('aria-pressed', 'false')
  await expect(page).toHaveURL(CLINIC)

  await sign.click()
  await expect(sign).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(`${CLINIC}/elements/point-1`)
  // Esc по шагам: первый прячет панель, второй снимает выбор.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(sign).toHaveAttribute('aria-pressed', 'false')
  await expect(page).toHaveURL(CLINIC)
})

test('карта: дорожка в адресе, пустое место снимает выбор, ссылка на элемент открывает его выбранным', async ({
  page,
}) => {
  const lane = page.getByRole('button', { name: 'Пациент', exact: true })
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })

  await lane.click()
  await expect(lane).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(`${CLINIC}/elements/lane-patient`)
  await expect(panel.getByRole('heading', { level: 2, name: 'Пациент' })).toBeVisible()

  const { x, y } = await boxOf(page.getByRole('region', { name: 'Запись к врачу' }))
  await page.mouse.click(x + 8, y + 8)
  await expect(lane).toHaveAttribute('aria-pressed', 'false')
  await expect(page).toHaveURL(CLINIC)
  await expect(panel).toHaveCount(0)

  await page.goto(`${CLINIC}/elements/${encodeURIComponent('trigger-Т1')}`)
  const trigger = page.getByRole('button', { name: /^Триггер «Запишусь на сайте\?»$/ })
  await expect(trigger).toHaveAttribute('aria-pressed', 'true')
  // На карте выбран один знак; «Подробности» островка — кнопка вида, не выбор.
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  await expect(map.getByRole('button', { pressed: true })).toHaveCount(1)
  await expect(panel.getByRole('heading', { name: 'Запишусь на сайте?' })).toBeVisible()
})

test('карта: «Линии» в панели точки — образец открывает линию, знак в её шапке — точку', async ({
  page,
}) => {
  const name = /^Точка «Хочу к врачу!»$/
  await page.getByRole('button', { name }).first().click()
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  const lines = panel.getByRole('region', { name: /^Линии: [1-9]/ })
  const sample = lines.getByRole('button', { name: /^Свойства линии: / }).first()
  const line = (await sample.getAttribute('aria-label'))?.replace('Свойства линии: ', '') ?? ''

  await sample.click()
  await expect(page).toHaveURL(/\/elements\/link-/)
  await expect(panel.getByRole('heading', { level: 2, name: line })).toBeVisible()
  await panel.getByRole('button', { name }).click()
  await expect(panel.getByRole('heading', { level: 2, name: 'Хочу к врачу!' })).toBeVisible()
})

test('карта: Esc в панели элемента прячет её, фокус возвращается на знак; второй Esc снимает выбор', async ({
  page,
}) => {
  const sign = page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()
  await sign.click()
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  // Нажатие на строку вида в шапке уводит фокус со знака: его вернёт Esc.
  await panel.getByText('Ключевая точка').click()
  await expect(sign).not.toBeFocused()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^Показать панель/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect(sign).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(CLINIC)
  await expect(panel).toHaveCount(0)
  await expect(sign).toBeFocused()
})

test('карта: столкновение правок — выбор в панели точки, пришедшая встаёт на карту', async ({
  page,
}) => {
  const projects = await page.request.get('/api/projects?org=clinic')
  const [project] = z
    .object({ data: z.array(z.object({ id: z.string() })) })
    .parse(await projects.json()).data
  // Столкновение: точку переименовали дважды, а «Б» пришла с вида, где она была «Хочу к врачу!».
  for (const [value, seen] of [
    ['А', 7],
    ['В', 8],
    ['Б', 7],
  ] as const) {
    const response = await page.request.post(
      `/api/projects/${project?.id ?? ''}/maps/zapis-k-vrachu/changes`,
      {
        data: {
          action: 'edit',
          target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
          value,
          expected_version: seen,
          seen_load: '2026-11-29T10:00:00Z',
          request_id: crypto.randomUUID(),
        },
      },
    )
    expect(response.ok()).toBe(true)
  }

  await page.goto(`${CLINIC}/elements/point-1`)
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  const collision = panel.getByRole('region', { name: 'Две правки в одном месте' })
  await expect(collision.getByRole('group', { name: `Действующая` })).toContainText('В')
  await expect(collision.getByRole('group', { name: 'Пришедшая' })).toContainText('Б')
  await expectAccessible(page)

  await collision.getByRole('button', { name: 'Подтвердить пришедшую' }).click()
  await expect(collision.getByRole('status')).toHaveText('Оставлена пришедшая')
  await expect(panel.getByRole('heading', { level: 2, name: 'Б' })).toBeVisible()
})

test('карта: «Назад» и «Вперёд» меняют выбор, а место и масштаб карты остаются', async ({
  page,
}) => {
  await detailsAtStart(page)
  const sign = page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()
  const scale = page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('status')
  await drag(page, sign, 60, 40)
  await sign.click()
  await expect(page).toHaveURL(`${CLINIC}/elements/point-1`)

  const small = await boxOf(sign)
  await page.keyboard.press('+')
  await expect(scale).toHaveText('100 %')
  await expect.poll(async () => (await boxOf(sign)).width).toBeCloseTo((small.width * 4) / 3, 1)
  await drag(page, sign, 90, 50)
  const place = await boxOf(sign)

  for (const [go, pressed] of [
    [() => page.goBack(), 'false'],
    [() => page.goForward(), 'true'],
  ] as const) {
    await go()
    await expect(sign).toHaveAttribute('aria-pressed', pressed)
    // Роутер возвращает прокрутку после отрисовки: сверяем место, когда она уже прошла.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    expect(await boxOf(sign)).toEqual(place)
    await expect(scale).toHaveText('100 %')
  }
})

for (const [width, height] of [
  [1440, 900],
  [900, 600],
] as const) {
  test(`карта: лист от шапки до низа окна ${width} × ${height}, без полей и прокрутки страницы`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })

    // Шапка и полоска разделов — по 48 px, граница листа — 1 px.
    const sheet = { x: 49, y: 49, width: width - 49, height: height - 49 }
    await expect
      .poll(() => page.getByRole('region', { name: 'Запись к врачу' }).boundingBox())
      .toEqual(sheet)
    expect(
      await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement
        return [scrollWidth, scrollHeight]
      }),
    ).toEqual([width, height])
  })
}

test('карта: цвета — из слоя токенов, шрифт — Noto Sans страницы', async ({ page }) => {
  const look = await page.evaluate(() => {
    const style = (selector: string) =>
      getComputedStyle(document.querySelector(selector) ?? document.documentElement)
    return {
      paper: style('.xpm-map').backgroundColor,
      ink: style('.xpm-name').color,
      lane: style('.xpm-band').backgroundColor,
      font: style('.xpm-name').fontFamily,
    }
  })

  expect(look.paper).toBe('rgb(35, 33, 30)')
  expect(look.ink).toBe('rgb(226, 222, 213)')
  expect(look.lane).toBe('rgb(38, 52, 40)')
  expect(look.font).toMatch(/^"Noto Sans"/)
})

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(', ')}`),
  ).toEqual([])
}

test('карта: доступность — axe с контрастом', async ({ page }) => {
  await expectAccessible(page)
})

test('карта с открытым элементом: доступность — axe с контрастом', async ({ page }) => {
  await page
    .getByRole('button', { name: /^Точка «Хочу к врачу!»$/ })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: 'Хочу к врачу!' })).toBeVisible()

  await expectAccessible(page)
})

test('новая карта: сказано, что делать дальше; доступность — axe с контрастом', async ({
  page,
}) => {
  await page.goto('/projects/clinic/maps/zabor-biomateriala')
  await expect(page.getByText('Здесь появится карта процесса.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Участник', exact: true })).toBeVisible()

  await expectAccessible(page)
})

test('без связи: над холстом — только чтение и время карты, правки нет; связь вернулась — правка есть', async ({
  page,
  context,
}) => {
  await context.setOffline(true)
  await expect(
    page.getByText(
      'Без связи карта только для чтения: правки не записываются, а введённое остаётся в поле до повтора',
    ),
  ).toBeVisible()
  await expect(page.getByText(/^Карта показана на \d\d:\d\d: /)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Добавить' })).toHaveCount(0)
  await expectAccessible(page)

  await context.setOffline(false)
  await expect(page.getByRole('button', { name: 'Добавить' })).toBeVisible()
})

test('карта только для чтения: строка над холстом; знак правки агента — причина и путь к правке; axe с контрастом', async ({
  page,
  api,
}) => {
  await api.scenario('read-only')
  await page.goto(CLINIC)
  await expect(page.getByText('Это карта-пример, её можно только читать')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Добавить' })).toHaveCount(0)
  await expectAccessible(page)

  await api.scenario('locked')
  await page.goto(`${CLINIC}/elements/point-3`)
  await expect(
    page.getByText('Чтобы изменить это место, сначала подтвердите или отклоните правку агента'),
  ).toBeVisible()
  const canvas = page.getByRole('region', { name: 'Запись к врачу' })
  await expect(canvas.getByRole('link', { name: 'Открыть правку' })).toHaveAttribute(
    'href',
    `${CLINIC}/changes`,
  )
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(
    panel.getByText('Чтобы изменить это поле, сначала подтвердите или отклоните правку агента'),
  ).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Открыть правку' })).toHaveAttribute(
    'href',
    `${CLINIC}/changes`,
  )
  await expectAccessible(page)
})

test('только чтение: у «Действий» в панели точки номера по порядку', async ({ page, api }) => {
  await api.scenario('read-only')
  await page.goto(`${CLINIC}/elements/point-2`)
  const block = page
    .getByRole('complementary', { name: 'Элемент карты' })
    .getByRole('region', { name: 'Блок под точкой' })
  const steps = block.locator('ol')
  await expect(steps.locator('li > span[aria-hidden="true"]')).toHaveText(['1.', '2.', '3.'])
  await expect(steps).toMatchAriaSnapshot(`
    - list:
      - listitem: поиск врача по специальности
      - listitem: просмотр свободных окон
      - listitem: ввод имени и телефона
  `)
  // У других подразделов номеров нет.
  await expect(block.locator('li > span[aria-hidden="true"]')).toHaveCount(3)
})

test('карта: подсказка кнопки островка — над ней через 8, по середине; нажатие её убирает', async ({
  page,
}) => {
  const whole = page
    .getByRole('toolbar', { name: 'Инструменты карты' })
    .getByRole('button', { name: 'Вся карта' })
  const tip = page.getByRole('tooltip')
  await whole.hover()
  await expect(tip).toHaveText('Вся карта')
  await settled(tip)
  const button = await boxOf(whole)
  const sheet = await boxOf(tip)
  expect(button.y - (sheet.y + sheet.height)).toBeCloseTo(8, 0)
  expect(sheet.x + sheet.width / 2).toBeCloseTo(button.x + button.width / 2, 0)
  await whole.click()
  await expect(tip).toBeHidden()
})

test('карта: подсказка обозначения — у знака над ним, у линии над указателем и за ним; мелко — подсказок нет', async ({
  page,
}) => {
  await detailsAtStart(page)
  const tip = page.getByRole('tooltip')
  const sign = page.locator('.xpm-node[data-node="1"] .xpm-sign')
  await sign.hover()
  await expect(tip).toHaveText((await sign.getAttribute('data-tip')) ?? '—')
  await settled(tip)
  const box = await boxOf(sign)
  const sheet = await boxOf(tip)
  // над знаком через 8, а у верха окна места нет — под ним
  const gap = Math.max(box.y - (sheet.y + sheet.height), sheet.y - (box.y + box.height))
  expect(gap).toBeCloseTo(8, 0)

  // Место на линии посреди окна, где указатель попадает в саму полосу линии, а не в знак или подпись.
  const free = await page.evaluate(() => {
    const inside = (x: number, y: number) =>
      x > 250 && x < window.innerWidth - 250 && y > 150 && y < window.innerHeight - 150
    for (const path of document.querySelectorAll<SVGPathElement>('.xpm-hits path[data-line]')) {
      const ctm = path.getScreenCTM()
      const length = path.getTotalLength()
      if (!ctm || length === 0) continue
      for (const share of [0.5, 0.3, 0.7]) {
        const p = path.getPointAtLength(length * share)
        const x = p.x * ctm.a + p.y * ctm.c + ctm.e
        const y = p.x * ctm.b + p.y * ctm.d + ctm.f
        if (inside(x, y) && document.elementFromPoint(x, y) === path) {
          return { x, y, tip: path.dataset.tip ?? '' }
        }
      }
    }
    return null
  })
  if (!free) throw new Error('у линий карты нет свободного места под указатель')
  await page.mouse.move(free.x, free.y)
  await expect(tip).toHaveText(free.tip)
  await settled(tip)
  const above = await boxOf(tip)
  expect(free.y - (above.y + above.height)).toBeCloseTo(12, 0)
  expect(above.x + above.width / 2).toBeCloseTo(free.x, 0)

  // Знак мельче 14 px — окно глушит подсказки карты.
  const region = page.getByRole('region', { name: 'Запись к врачу' })
  await region.focus()
  await page.keyboard.press('-')
  await page.keyboard.press('-')
  await expect(
    page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('status'),
  ).toHaveText('25 %')
  await expect(region).toHaveAttribute('data-tip-mute', '')
})

test('общий вид: наведение на знак — карточка с блоком знака рядом с ним, в видимой части; под указателем стоит, Esc её гасит', async ({
  page,
}) => {
  await expect(page.getByRole('button', { name: 'Подробности' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  // знак, у которого с подробностями под именем есть блок: в общем виде у него карточка, а не подсказка
  const owner = page
    .locator('.xpm-stage [data-node]')
    .filter({ has: page.locator('.xpm-sign:not([data-tip])') })
  const sign = owner.first().locator('.xpm-sign')
  await sign.hover()
  const card = page.getByRole('tooltip')
  await expect(card).toBeVisible()
  await expect(sign).toHaveAttribute('aria-describedby', (await card.getAttribute('id')) ?? '—')
  const box = await boxOf(owner.first())
  const sheet = await boxOf(card)
  const view = await boxOf(page.getByRole('region', { name: 'Запись к врачу' }))
  // рядом со знаком с подписью и не за краем окна карты
  expect(
    Math.min(
      Math.abs(sheet.x - (box.x + box.width)),
      Math.abs(box.x - (sheet.x + sheet.width)),
      Math.abs(sheet.y - (box.y + box.height)),
      Math.abs(box.y - (sheet.y + sheet.height)),
    ),
  ).toBeCloseTo(12, 0)
  expect(sheet.x).toBeGreaterThanOrEqual(view.x)
  expect(sheet.x + sheet.width).toBeLessThanOrEqual(view.x + view.width)
  await expectAccessible(page)

  // Указатель перевели со знака на карточку: окно карты он покинул уже на ней, а карточка стоит, пока он на ней, —
  // дольше 400 мс, через которые она гаснет без указателя.
  const text = (await card.textContent()) ?? '—'
  await page.mouse.move(sheet.x + sheet.width / 2, sheet.y + 16, { steps: 12 })
  await page.waitForTimeout(800)
  await expect(card).toHaveText(text)
  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()
})
