import { expectAccessible } from './a11y'
import { expect, settled, test } from './fixtures'

const MAP = '/projects/clinic/maps/zapis-k-vrachu'

test('оболочка: выбор карты, возврат к последней, раскрытая панель после перезагрузки', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto(MAP)
  const other = '/projects/clinic/maps/zabor-biomateriala'

  await page.getByRole('button', { name: 'Карта: Запись к врачу' }).click()
  await page.getByRole('link', { name: 'Забор биоматериала' }).click()
  await expect(page).toHaveURL(other)
  await expect(page.getByRole('navigation', { name: 'Сеть клиник' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  const sections = page.getByRole('navigation', { name: 'Разделы' })
  await expect(sections.getByRole('link')).toHaveText(['Карта', 'Файлы', 'Помощь'])
  await page.getByRole('link', { name: 'Помощь' }).click()
  await expect(page).toHaveURL('/learning')
  await expect(page.getByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Свернуть панель разделов' })).toBeVisible()
  await expect(sections.locator('[aria-current="page"]')).toHaveText(['Помощь'])

  await page.getByRole('link', { name: 'Файлы' }).click()
  await expect(page).toHaveURL(`${other}/files`)
  await page.getByRole('link', { name: 'Карта', exact: true }).click()
  await expect(page).toHaveURL(other)
})

test('раскладка: рамка во всё окно без прокрутки, полотно без полей, панель справа до низа', async ({
  page,
  api,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await api.scenario('populated')
  await page.goto(`${MAP}/elements/point-3`)
  const panel = page.getByRole('complementary', { name: 'Элемент карты' })
  await expect(panel.getByRole('heading', { name: 'Дозвон в клинику' })).toBeVisible()

  expect(await page.getByRole('banner').boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 1440,
    height: 48,
  })
  const sections = page.getByRole('navigation', { name: 'Разделы' })
  expect(await sections.boundingBox()).toEqual({ x: 0, y: 48, width: 48, height: 852 })
  // Лист начинается за своей границей в 1 px: сверху и слева.
  expect(await page.getByRole('main').boundingBox()).toEqual({
    x: 49,
    y: 49,
    width: 1391,
    height: 851,
  })
  const canvas = page.getByRole('region', { name: 'Запись к врачу' })
  expect(await canvas.boundingBox()).toEqual(await page.getByRole('main').boundingBox())
  // Панель выезжает справа: место меряется, когда она встала.
  await expect
    .poll(() => panel.locator('> div').boundingBox())
    .toEqual({
      x: 1080,
      y: 49,
      width: 360,
      height: 851,
    })
  // Кнопка панели у скрытой панели — язычок: та же высота и тот же размер, а правым краем — у края окна.
  const toggle = panel.getByRole('button', { name: /^(Скрыть|Показать) панель/ })
  const place = await toggle.boundingBox()
  expect(place).toMatchObject({ x: 1384, width: 32, height: 32 })
  await toggle.click()
  await expect(
    panel.getByRole('button', { name: 'Показать панель: Дозвон в клинику' }),
  ).toBeVisible()
  expect(await toggle.boundingBox()).toEqual({ x: 1440 - 32, y: place?.y, width: 32, height: 32 })

  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  // Панель разделов раскрывается движением: ширину меряем, когда она встала.
  await expect.poll(async () => (await sections.boundingBox())?.width).toBe(240)
  const heights = () =>
    page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight])
  expect(await heights()).toEqual([900, 900])

  await page.goto(`${MAP}/files`)
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toBeVisible()
  await expect.poll(() => heading.boundingBox()).toMatchObject({ x: 241 + 24, y: 49 + 24 })
  expect(await heights()).toEqual([900, 900])
})

test.describe('светлая тема в системе', () => {
  test.use({ colorScheme: 'light' })

  test('тема одна — тёмная: переключателя нет, кабинет остаётся тёмным', async ({ page, api }) => {
    await api.scenario('populated')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const { scheme, background } = await page.evaluate(() => ({
      scheme: getComputedStyle(document.documentElement).colorScheme,
      background: getComputedStyle(document.body).backgroundColor,
    }))
    expect(scheme).toBe('dark')
    expect(background).toBe('rgb(17, 14, 10)')
  })
})

test('шрифт — Noto Sans дизайн-системы, прямой и курсив, файлы раздаёт сам кабинет', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const { family, files } = await page.evaluate(async () => {
    const upright = await document.fonts.load('14px "Noto Sans"', 'Карта map')
    const italic = await document.fonts.load('italic 14px "Noto Sans"', 'Карта map')
    return {
      family: getComputedStyle(document.body).fontFamily,
      files: [...upright, ...italic].map((face) => `${face.style} ${face.status}`),
    }
  })
  expect(family).toMatch(/^"Noto Sans"/)
  expect(files).toEqual(['normal loaded', 'normal loaded', 'italic loaded', 'italic loaded'])
})

test('доступность раскрытого: меню, список карт, левая панель — axe с контрастом', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto(MAP)

  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  await page.getByRole('button', { name: 'Метод: КПО' }).click()
  await expect(page.getByRole('menu', { name: 'Метод' })).toBeVisible()
  await expectAccessible(page, 'меню методов')

  await page.getByRole('button', { name: 'Карта: Запись к врачу' }).click()
  await expect(page.getByRole('navigation', { name: 'Сеть клиник' })).toBeVisible()
  await expectAccessible(page, 'список карт')

  await page.getByRole('button', { name: 'Профиль' }).click()
  await expect(page.getByRole('menu', { name: 'Меню кабинета' })).toBeVisible()
  await expectAccessible(page, 'меню профиля')
})

test('нет такого адреса — «не найдено» внутри оболочки; axe с контрастом', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto('/net-takogo-adresa')
  await expect(page.getByRole('heading', { level: 1, name: 'Страница не найдена' })).toBeVisible()
  await expectAccessible(page, '/net-takogo-adresa')
})

test('смена экрана: фокус — на заголовке нового экрана, выбор знака его не уводит', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto(MAP)
  const title = page.getByRole('heading', { level: 1, name: 'Карта «Запись к врачу»' })
  await expect(title).toBeAttached()
  await expect(title).not.toBeFocused()

  await page.getByRole('link', { name: 'Помощь' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'База знаний' })).toBeFocused()
  await page.getByRole('link', { name: 'Карта', exact: true }).click()
  await expect(title).toBeFocused()

  const sign = page.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()
  await sign.click()
  await expect(page).toHaveURL(`${MAP}/elements/point-1`)
  await expect(sign).toBeFocused()
})

test('подсказки полоски — справа от пункта через 8, у кнопки панели — через 12', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto(MAP)
  const sections = page.getByRole('navigation', { name: 'Разделы' })
  const tip = page.getByRole('tooltip')
  for (const [name, gap] of [
    ['Профиль', 8],
    ['Развернуть панель разделов', 12],
  ] as const) {
    const item = sections.getByRole('button', { name })
    await item.hover()
    await expect(tip).toHaveText(name)
    await settled(tip)
    const [own, sheet] = [await item.boundingBox(), await tip.boundingBox()]
    if (!own || !sheet) throw new Error('подсказки или пункта нет на экране')
    expect(sheet.x - (own.x + own.width)).toBeCloseTo(gap, 0)
    expect(sheet.y + sheet.height / 2).toBeCloseTo(own.y + own.height / 2, 0)
  }
})

test('левая панель: ширина едет 200 мс, край листа идёт за ней каждый кадр; reduced-motion — сразу', async ({
  page,
  api,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await api.scenario('populated')
  await page.goto(MAP)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
  // Движение замедлено в 20 раз: на ходу его успевают поймать и поставить на паузу.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.05 })
  const sections = page.getByRole('navigation', { name: 'Разделы' })
  const sheet = page.getByRole('main').locator('xpath=..')
  // Ширина панели и край листа — в раскладке: лист не едет transform, он идёт за краем панели.
  const edges = async () => [
    await sections.evaluate((node: HTMLElement) => node.offsetWidth),
    await sheet.evaluate((node: HTMLElement) => node.offsetLeft),
  ]
  const moving = () =>
    sections.evaluate((node) =>
      node.getAnimations().map((animation) => {
        animation.pause()
        const property = animation instanceof CSSTransition ? animation.transitionProperty : ''
        return [property, animation.effect?.getTiming().duration]
      }),
    )
  expect(await edges()).toEqual([48, 48])

  await page.getByRole('button', { name: 'Развернуть панель разделов' }).click()
  expect(await moving()).toEqual([['width', 200]])
  await sections.evaluate((node) => {
    for (const animation of node.getAnimations()) animation.currentTime = 100
  })
  const [width = 0, edge] = await edges()
  expect(width).toBeGreaterThan(48)
  expect(width).toBeLessThan(240)
  expect(edge).toBe(width)
  await sections.evaluate((node) => {
    for (const animation of node.getAnimations()) animation.finish()
  })
  await expect.poll(edges).toEqual([240, 240])

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Свернуть панель разделов' }).click()
  expect(await moving()).toEqual([])
  expect(await edges()).toEqual([48, 48])
})
