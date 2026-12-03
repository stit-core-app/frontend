import { expect, test } from './fixtures'

// Сколько разных цветов в рисунке холста: бумага, тона дорожек, тушь линий и знаков.
function colors(canvas: HTMLCanvasElement): number {
  const context = canvas.getContext('2d')
  if (!context || canvas.width === 0) return 0
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const seen = new Set<string>()
  for (let index = 0; index < data.length; index += 16) {
    seen.add(`${data[index]},${data[index + 1]},${data[index + 2]}`)
  }
  return seen.size
}

test('карточка карты — миниатюра первым видом: дорожки, линии, знаки и подписи на холсте', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  await page.goto('/projects/clinic')
  const paper = page.getByRole('article', { name: 'Запись к врачу' }).locator('.xpm-preview-paper')

  await expect(paper).toBeVisible()
  await expect.poll(() => paper.evaluate(colors)).toBeGreaterThan(4)
})
