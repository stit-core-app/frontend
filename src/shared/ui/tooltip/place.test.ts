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

  it('у карты — в её видимой части: над краем места нет — под элементом, к правому краю не прижимается', () => {
    const room = { left: 200, top: 100, width: 500, height: 400 }
    expect(placeTip(box(400, 110), tip, 'above', room, 8)).toEqual({ x: 366, y: 150 })
    expect(placeTip(box(690, 300), tip, 'above', room, 8)).toEqual({ x: 592, y: 264 })
    expect(placeTip(box(190, 300), tip, 'above', room, 8)).toEqual({ x: 208, y: 264 })
    expect(placeTip(box(400, 480), tip, 'below', room, 8)).toEqual({ x: 366, y: 464 })
  })

  it('из окна не выходит', () => {
    expect(placeTip(box(0, 300), tip, 'above', view, 8)).toEqual({ x: 8, y: 264 })
    expect(placeTip(box(990, 300), tip, 'above', view, 8)).toEqual({ x: 892, y: 264 })
    expect(placeTip(box(990, 590), tip, 'right', view, 8)).toEqual({ x: 892, y: 564 })
  })
})
