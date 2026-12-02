import { measureTexts } from './measure'

afterEach(() => {
  vi.restoreAllMocks()
})

const list = (...rects: DOMRect[]): DOMRectList =>
  Object.assign(rects, { item: (index: number) => rects[index] ?? null })

// Коробки текстов — во всю ширину, строки — короче: у узла кончаются на 106 px, у пустой подписи их нет.
function layer() {
  const root = document.createElement('div')
  root.innerHTML = `
    <div data-size="label:1">Имя<span class="tag">есть</span></div>
    <div data-size="brief:1">Имя<span class="tag">есть</span></div>
    <div data-size="zone-256:z1">Серая зона</div>
    <div data-size="line:0">ждёт<span>ответа</span></div>
    <p>не текст карты</p>
  `
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.matches('span')) return new DOMRect(10, 0, 160, 20)
    return new DOMRect(10, 0, 256, 64)
  })
  vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue(
    list(new DOMRect(10, 0, 64, 20), new DOMRect(10, 20, 96, 20)),
  )
  return root
}

it('у подписей узлов обоих видов и зон ширина — по самой длинной строке или пометке, у остальных — по коробке', () => {
  expect([...measureTexts(layer())]).toEqual([
    ['label:1', [5, 2]],
    ['brief:1', [5, 2]],
    ['zone-256:z1', [3, 2]],
    ['line:0', [8, 2]],
  ])
})

it('текста нет — ширины тоже нет', () => {
  const root = layer()
  vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue(list())

  expect(measureTexts(root).get('zone-256:z1')).toEqual([0, 2])
})
