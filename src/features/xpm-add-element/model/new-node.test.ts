import { addedNodeId, newNodeDraft } from './new-node'

describe('новый узел', () => {
  it('правка добавления: адрес вида без номера, значение — узел без номера', () => {
    const node = { type: 'trigger', lane: 'pacient', at: 3, name: 'Есть направление?' } as const

    expect(newNodeDraft('zapis-k-vrachu', node)).toEqual({
      action: 'add',
      target: { ref: 'xpm:trigger:zapis-k-vrachu' },
      value: node,
    })
  })

  it('номер нового узла — из первой записи ответа; ответа нет или в нём нет номера — null', () => {
    const result = (after: unknown) => ({
      n: 8,
      version: 8,
      state: null,
      items: [{ ref: 'xpm:point:zapis-k-vrachu/18', op: 'добавление' as const, after }],
    })

    expect(addedNodeId(result({ id: '18', type: 'point' }))).toBe('18')
    expect(addedNodeId(result({ type: 'point' }))).toBeNull()
    expect(addedNodeId(result({ id: '' }))).toBeNull()
    expect(addedNodeId({ n: 8, version: 8, state: null, items: [] })).toBeNull()
    expect(addedNodeId(null)).toBeNull()
  })
})
