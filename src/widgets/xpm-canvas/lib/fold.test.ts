import { FOLD, Fold, foldEase, viewMoves } from './fold'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// Лист карты в миниатюре: полоса дорожки, тень, линии с маркером, контуры, полосы нажатия, подпись линии и узел
// с подробностями.
function sheetOf() {
  const sheet = document.createElement('div')
  const stage = document.createElement('div')
  const band = document.createElement('div')
  const ghost = document.createElement('div')
  band.className = 'xpm-band'
  ghost.className = 'xpm-ghost'
  stage.append(band, ghost)
  stage.insertAdjacentHTML(
    'beforeend',
    [
      '<svg class="xpm-lines"><marker id="tip"></marker><path></path></svg>',
      '<svg class="xpm-paths"></svg>',
      '<svg class="xpm-hits"></svg>',
      '<div class="xpm-text" data-line="1>2">да</div>',
      '<div class="xpm-node" data-node="1"><button data-ref="xpm:point:k/1">Запись</button>',
      '<div class="xpm-block">с телефона</div></div>',
    ].join(''),
  )
  sheet.append(stage)
  document.body.append(sheet)
  onTestFinished(() => {
    sheet.remove()
  })
  return { sheet, ghost }
}

it('переезд — cubic in-out: медленный старт, быстрая середина, мягкая остановка', () => {
  const path = [-0.1, 0, 0.25, 0.5, 0.75, 1, 1.1].map((time) => foldEase(time))
  expect(path.map((share) => Math.round(share * 1000) / 1000)).toEqual([
    0, 0, 0.063, 0.5, 0.938, 1, 1,
  ])
})

it('движение вида — по токену ДС: длиннее нуля — плавно; 0 мс или токена нет — сразу', () => {
  const root = document.documentElement.style
  onTestFinished(() => {
    root.removeProperty('--motion-transition-mapView')
  })
  expect(viewMoves()).toBe(false)

  root.setProperty('--motion-transition-mapView', '200ms ease')
  expect(viewMoves()).toBe(true)
  root.setProperty('--motion-transition-mapView', '0ms ease')
  expect(viewMoves()).toBe(false)
})

it('смена вида: прежний вид — в тени, без полос дорожек, контуров и адресов; через время переезда тени нет', () => {
  vi.useFakeTimers()
  const { sheet, ghost } = sheetOf()
  const fold = new Fold()

  fold.start(sheet)
  expect(sheet.dataset.fold).toBe('a')
  expect(sheet.style.getPropertyValue('--fold-time')).toBe(`${FOLD}ms`)
  for (const kept of ['xpm-lines', 'да', 'xpm-node', 'с телефона']) {
    expect(ghost.innerHTML).toContain(kept)
  }
  for (const gone of ['xpm-band', 'xpm-paths', 'xpm-hits', 'id=', 'data-node', 'data-ref']) {
    expect(ghost.innerHTML).not.toContain(gone)
  }
  expect(sheet.innerHTML).toContain('data-node="1"')

  fold.settle(sheet)
  vi.advanceTimersByTime(FOLD - 1)
  expect(sheet.dataset.fold).toBe('a')
  vi.advanceTimersByTime(1)
  expect(sheet.dataset.fold).toBeUndefined()
  expect(sheet.style.getPropertyValue('--fold-time')).toBe('')
  expect(ghost.innerHTML).toBe('')
})

it('повтор посреди пути — назад с того же места: время короче во столько раз, сколько пути пройдено, тени нет', () => {
  vi.useFakeTimers()
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
  const { sheet, ghost } = sheetOf()
  const fold = new Fold()
  fold.start(sheet)
  fold.settle(sheet)

  now.mockReturnValue(1000 + FOLD / 2)
  fold.start(sheet)
  expect(sheet.dataset.fold).toBe('b')
  expect(ghost.innerHTML).toBe('')
  expect(sheet.style.getPropertyValue('--fold-time')).toBe(`${FOLD / 2}ms`)
  vi.advanceTimersByTime(FOLD)
  expect(sheet.dataset.fold).toBe('b')

  // повтор повтора: обратный путь 140 мс пройден на четверть времени — узлы прошли 1/16 его пути
  fold.settle(sheet)
  now.mockReturnValue(1000 + FOLD / 2 + FOLD / 8)
  fold.start(sheet)
  expect(sheet.dataset.fold).toBe('a')
  expect(sheet.style.getPropertyValue('--fold-time')).toBe('149ms')
  fold.settle(sheet)
  vi.advanceTimersByTime(148)
  expect(sheet.dataset.fold).toBe('a')
  vi.advanceTimersByTime(1)
  expect(sheet.dataset.fold).toBeUndefined()
})

it('закрытое окно карты смену вида не завершает', () => {
  vi.useFakeTimers()
  const { sheet } = sheetOf()
  const fold = new Fold()
  fold.start(sheet)
  fold.settle(sheet)

  fold.stop()
  vi.advanceTimersByTime(FOLD)
  expect(sheet.dataset.fold).toBe('a')
})
