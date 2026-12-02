import { placeTip } from './place'

const view = { width: 1000, height: 600 }
const tip = { width: 100, height: 28 }
const box = (left: number, top: number, width = 32, height = 32) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
})

describe('место подсказки', () => {
  it('над элементом по середине, через 8', () => {
    expect(placeTip(box(400, 300), tip, 'above', view, 8)).toEqual({ x: 366, y: 264 })
  })

  it('над элементом места нет — под ним', () => {
    expect(placeTip(box(400, 20), tip, 'above', view, 8)).toEqual({ x: 366, y: 60 })
  })

  it('у шапки — под элементом', () => {
    expect(placeTip(box(400, 300), tip, 'below', view, 8)).toEqual({ x: 366, y: 340 })
  })

  it('у левой панели — справа через заданный отступ, по середине высоты', () => {
    expect(placeTip(box(8, 300), tip, 'right', view, 12)).toEqual({ x: 52, y: 302 })
  })

  it('из окна не выходит', () => {
    expect(placeTip(box(0, 300), tip, 'above', view, 8)).toEqual({ x: 8, y: 264 })
    expect(placeTip(box(990, 300), tip, 'above', view, 8)).toEqual({ x: 892, y: 264 })
    expect(placeTip(box(990, 590), tip, 'right', view, 8)).toEqual({ x: 892, y: 564 })
  })
})
