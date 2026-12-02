import { markdownBlocks, yamlLines } from './text'

describe('yamlLines', () => {
  it('ключ верхнего уровня — подложкой, вложенный — полужирным, двоеточие и дефисы — тише', () => {
    expect(yamlLines('map:\n  name: Запись\nnodes:\n  - id: "1"\n    type: point\n')).toEqual([
      {
        indent: 0,
        parts: [
          { kind: 'top', text: 'map' },
          { kind: 'quiet', text: ':' },
        ],
      },
      {
        indent: 2,
        parts: [
          { kind: 'plain', text: '  ' },
          { kind: 'key', text: 'name' },
          { kind: 'quiet', text: ':' },
          { kind: 'plain', text: ' Запись' },
        ],
      },
      {
        indent: 0,
        parts: [
          { kind: 'top', text: 'nodes' },
          { kind: 'quiet', text: ':' },
        ],
      },
      {
        indent: 2,
        parts: [
          { kind: 'plain', text: '  ' },
          { kind: 'quiet', text: '- ' },
          { kind: 'key', text: 'id' },
          { kind: 'quiet', text: ':' },
          { kind: 'plain', text: ' "1"' },
        ],
      },
      {
        indent: 4,
        parts: [
          { kind: 'plain', text: '    ' },
          { kind: 'key', text: 'type' },
          { kind: 'quiet', text: ':' },
          { kind: 'plain', text: ' point' },
        ],
      },
    ])
  })

  it('комментарий и строка без ключа — как есть; последней пустой строки нет', () => {
    expect(yamlLines('# карта\n  - просто текст\n\n')).toEqual([
      { indent: 0, parts: [{ kind: 'quiet', text: '# карта' }] },
      { indent: 2, parts: [{ kind: 'plain', text: '  - просто текст' }] },
      { indent: 0, parts: [] },
    ])
  })

  it('внутри блока «|» ключей нет, пустая строка блок не кончает; кончает строка того же отступа', () => {
    const lines = yamlLines('note: |\n  время: утро\n\n  ещё: строка\nnext: 1')
    expect(lines.map(({ parts }) => parts.map(({ kind }) => kind))).toEqual([
      ['top', 'quiet', 'plain'],
      ['plain'],
      [],
      ['plain'],
      ['top', 'quiet', 'plain'],
    ])
  })

  it('блок у пункта списка кончается на следующем пункте', () => {
    const lines = yamlLines('items:\n  - text: >-\n      часть: одна\n  - text: две')
    expect(lines.map(({ parts }) => parts.map(({ kind }) => kind))).toEqual([
      ['top', 'quiet'],
      ['plain', 'quiet', 'key', 'quiet', 'plain'],
      ['plain'],
      ['plain', 'quiet', 'key', 'quiet', 'plain'],
    ])
  })
})

describe('markdownBlocks', () => {
  it('заголовки, абзац из соседних строк, список и таблица без строки-разделителя', () => {
    const text = [
      '<!-- собрано утилитой -->',
      '# Запись к врачу',
      '',
      'Первая строка',
      'вторая строка.',
      '',
      '## Дорожки',
      '- Пациент',
      '- Регистратура',
      '1. Врач',
      '',
      '| Номер | Узел |',
      '|---|---|',
      '| 1 | Выбор |',
      '#### Глубже',
    ].join('\n')

    expect(markdownBlocks(text)).toEqual([
      { kind: 'heading', level: 1, text: 'Запись к врачу' },
      { kind: 'paragraph', text: 'Первая строка вторая строка.' },
      { kind: 'heading', level: 2, text: 'Дорожки' },
      { kind: 'list', items: ['Пациент', 'Регистратура', 'Врач'] },
      { kind: 'table', head: ['Номер', 'Узел'], rows: [['1', 'Выбор']] },
      { kind: 'heading', level: 4, text: 'Глубже' },
    ])
  })

  it('пустая строка разводит списки и таблицы; строка после списка — новый абзац', () => {
    expect(markdownBlocks('- а\n\n- б\nтекст\n| x |\n\n| y |')).toEqual([
      { kind: 'list', items: ['а'] },
      { kind: 'list', items: ['б'] },
      { kind: 'paragraph', text: 'текст' },
      { kind: 'table', head: ['x'], rows: [] },
      { kind: 'table', head: ['y'], rows: [] },
    ])
  })
})
