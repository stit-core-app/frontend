import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { useMapChange } from '@/entities/xpm-map'
import { MapEditProvider, useMapEdit } from './map-edit'

type MapChange = ReturnType<typeof useMapChange>

const changeWith = (last: number | null) =>
  ({
    last,
    record: vi.fn().mockResolvedValue(null),
    undo: vi.fn().mockResolvedValue(null),
  }) as unknown as MapChange

function setup(change: MapChange, editable = true) {
  let current = change
  const begin = vi.fn()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MapEditProvider map="m" editable={editable} change={current} begin={begin}>
      {children}
    </MapEditProvider>
  )
  const view = renderHook(() => useMapEdit(), { wrapper })
  return {
    ...view,
    begin,
    swap: (next: MapChange) => {
      current = next
      view.rerender()
    },
  }
}

describe('правка карты из окна карты', () => {
  it('вне окна карты правки нет — панель только читает', () => {
    expect(renderHook(() => useMapEdit()).result.current).toBeNull()
  })

  it('адрес карты, можно ли править и режимы «Соединить» и «Перенести» — от окна карты', () => {
    const { result, begin } = setup(changeWith(null), false)
    expect(result.current).toMatchObject({ map: 'm', editable: false, held: false })

    result.current?.begin('move', '7')
    expect(begin).toHaveBeenCalledExactlyOnceWith('move', '7')
  })

  it('выбранный элемент держит правка агента — панели это видно', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MapEditProvider map="m" editable={false} held change={changeWith(null)} begin={vi.fn()}>
        {children}
      </MapEditProvider>
    )
    expect(renderHook(() => useMapEdit(), { wrapper }).result.current).toMatchObject({
      editable: false,
      held: true,
    })
  })

  it('запись и отмена — у записи правок окна на момент вызова', async () => {
    const first = changeWith(4)
    const { result, swap } = setup(first)
    const edit = result.current
    const later = changeWith(5)
    swap(later)
    const draft = { action: 'remove', target: { ref: 'xpm:point:m/1' }, value: null } as const

    await edit?.record(draft)
    expect(later.record).toHaveBeenCalledWith(draft)
    expect(first.record).not.toHaveBeenCalled()

    expect(await edit?.undo(5)).toBeNull()
    expect(later.undo).toHaveBeenCalledOnce()
  })

  it('отменить можно только последнюю свою правку: после неё записали другую — undo-unavailable', async () => {
    const change = changeWith(6)
    const { result } = setup(change)

    expect(await result.current?.undo(5)).toBe('undo-unavailable')
    expect(change.undo).not.toHaveBeenCalled()
  })
})
