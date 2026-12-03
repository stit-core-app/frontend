import type { Locator, Page } from '@playwright/test'
import { detailsAtStart, expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
  await detailsAtStart(page)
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

// Полоса нажатия линии: её концы через «>». Рамка пути у прямой линии нулевой высоты, и Playwright считает её
// невидимой: нажатие и наведение — силой, в середину линии; что полоса нажимается, проверяет результат.
const strip = (page: Page, line: string) =>
  page.locator('.xpm-hits').locator(`[data-line="${line}"]`)

// Подпись линии на карте: ветка, канал или текст у линии.
const label = (page: Page, line: string) => page.locator(`.xpm-text[data-line="${line}"]`)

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
  const sign = page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()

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
  const sign = page.getByRole('button', { name: 'Точка «Подтверждение записи»' })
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
  await expect(focused).toHaveAccessibleName('Событие «Появились симптомы»')

  await page.keyboard.press('ArrowRight')
  await expect(focused).toHaveAccessibleName(/^Точка «Хочу к врачу!»$/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`${CLINIC}/elements/point-1`)
  // Второй Enter — когда выбор уже на экране: адрес меняется раньше, чем загрузится панель элемента.
  await expect(focused).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(CLINIC)
  await expect(focused).toHaveAttribute('aria-pressed', 'false')

  await page.keyboard.press('End')
  await expect(focused).not.toHaveAccessibleName(/^Точка «Хочу к врачу!»$/)
  await page.keyboard.press('Home')
  await expect(focused).toHaveAccessibleName('Событие «Появились симптомы»')
  await page.keyboard.press('Tab')
  await expect(page.locator('.xpm-sign:focus')).toHaveCount(0)
})

test('линия: полоса нажатия и подпись выбирают линию, адрес — её концы, у выбранной — контур выбора', async ({
  page,
}) => {
  await atFullSize(page)
  await strip(page, '1>Т1').click({ force: true })
  await expect(page).toHaveURL(/\/elements\/link-1%3E%D0%A21$/)
  await expect(page.locator('.xpm-paths .xpm-path-selected')).toHaveCount(1)

  await label(page, 'Т1>2').filter({ hasText: /^Да$/ }).click()
  await expect(page).toHaveURL(/\/elements\/link-%D0%A21%3E2$/)
  // Esc по шагам: первый прячет панель, второй снимает выбор.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(CLINIC)
  // Указатель остался на подписи: у линии контур наведения, контура выбора нет.
  await expect(page.locator('.xpm-paths .xpm-path-selected')).toHaveCount(0)
  await expect(page.locator('.xpm-paths .xpm-path-hover')).toHaveCount(1)
})

test('пути при наведении: у линии — контур и рамки концов, у знака — контуры всех его линий', async ({
  page,
}) => {
  await atFullSize(page)
  const contours = page.locator('.xpm-paths .xpm-path-hover')
  const ends = page.locator('.xpm-node[data-put]')

  await strip(page, '1>Т1').hover({ force: true })
  await expect(contours).toHaveCount(1)
  await expect(ends).toHaveCount(2)

  await page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).hover()
  await expect(contours).toHaveCount(2)
  await expect(ends).toHaveCount(1)

  await page.mouse.move(0, 0)
  await expect(contours).toHaveCount(0)
})

// Места дорожек и узлов на листе: по ним видно, что раскладка не сдвинулась.
const places = (page: Page) =>
  page
    .locator('.xpm-stage')
    .locator('.xpm-band, [data-node]')
    .evaluateAll((parts) => parts.map((part) => part.getAttribute('style')))

test('выбор точки зажигает каналы: у неё — вход, у соседа — выход временной плашкой; карта не прыгает', async ({
  page,
}) => {
  await atFullSize(page)
  const point = page.getByRole('button', { name: 'Точка «Получение результата»' })
  const chips = (node: string) => page.locator(`[data-node="${node}"] .xpm-chip`)
  const before = await places(page)

  await point.click()
  await expect(chips('16').and(page.locator('[data-side="in"]'))).toHaveText('Почта')
  await expect(chips('13.1').and(page.locator('[data-side="out"][data-extra]'))).toHaveText('Почта')
  await expect(point).toHaveAttribute('aria-description', 'Каналы: Почта. Вход по каналам: Почта')
  expect(await places(page)).toEqual(before)

  // Esc по шагам: первый прячет панель, второй снимает выбор.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.locator('.xpm-chip[data-side]')).toHaveCount(0)
})

// Рамки плашки, её знака и слова: слово — текстовый узел, его рамку даёт Range.
const plateParts = (plate: Locator) =>
  plate.evaluate((element) => {
    const frame = ({ top, bottom, left, right }: DOMRect) => ({ top, bottom, left, right })
    const word = document.createRange()
    word.selectNodeContents(
      [...element.childNodes].find((part) => part.nodeType === Node.TEXT_NODE) ?? element,
    )
    return {
      plate: frame(element.getBoundingClientRect()),
      sign: frame(element.querySelector('svg')?.getBoundingClientRect() ?? new DOMRect()),
      word: frame(word.getBoundingClientRect()),
    }
  })

test('плашка канала у пунктов «Входа» и «Выхода» цельная: слово в рамке плашки, на одной строке со знаком', async ({
  page,
}) => {
  await atFullSize(page)
  const plate = (node: string, side: 'in' | 'out') =>
    page.locator(`.xpm-stage [data-node="${node}"] .xpm-channel-plate[data-side="${side}"]`)
  // «Подтверждение записи» получает СМС на вход, «Внесение записи в расписание» отдаёт его на выход.
  for (const [node, side] of [
    ['6', 'in'],
    ['5', 'out'],
  ] as const) {
    await expect(plate(node, side)).toHaveText('СМС')
    const { plate: frame, sign, word } = await plateParts(plate(node, side))
    const middle = (word.top + word.bottom) / 2
    expect(middle, `слово в рамке плашки, ${side}`).toBeGreaterThan(frame.top)
    expect(middle, `слово в рамке плашки, ${side}`).toBeLessThan(frame.bottom)
    expect(word.left).toBeGreaterThanOrEqual(frame.left)
    expect(word.right).toBeLessThanOrEqual(frame.right)
    const level = (sign.top + sign.bottom) / 2
    expect(level, `знак на строке слова, ${side}`).toBeGreaterThan(word.top)
    expect(level, `знак на строке слова, ${side}`).toBeLessThan(word.bottom)
    // Знак «Входа» — перед словом, «Выхода» — после.
    expect(side === 'in' ? word.left - sign.right : sign.left - word.right).toBeGreaterThan(0)
  }
})
