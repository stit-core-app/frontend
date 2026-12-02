import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { FileText } from './file-text'

describe('FileText', () => {
  it('файл как есть: строки с номерами, ключи выделены, повторы строк не теряются', async () => {
    const { container } = render(
      <FileText as="code" text={'map:\n  name: Запись\n# итог\n# итог\nnodes: []\n'} />,
    )

    expect(screen.getAllByText(/^\d+$/).map((number) => number.textContent)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ])
    expect(screen.getByText('map', { selector: 'span' })).toHaveClass('bg-highlight')
    expect(screen.getByText('name', { selector: 'span' })).toHaveClass('font-semibold')
    expect(screen.getAllByText('# итог', { selector: 'span' })).toHaveLength(2)
    await expectNoA11yViolations(container)
  })

  it('текст для чтения: заголовки ниже заголовка листа, абзацы, списки и таблицы', async () => {
    const { container } = render(
      <FileText
        as="markdown"
        text={[
          '# Запись к врачу',
          'Абзац.',
          '## Дорожки',
          '- Пациент',
          '- Врач',
          '### Узлы',
          '| Номер | Узел |',
          '|---|---|',
          '| 1 | Выбор |',
          '| 2 | Выбор |',
          '#### Ещё',
        ].join('\n')}
      />,
    )

    expect(screen.getByRole('heading', { level: 3, name: 'Запись к врачу' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'Дорожки' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 5, name: 'Узлы' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 6, name: 'Ещё' })).toBeInTheDocument()
    expect(screen.getByText('Абзац.')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Пациент',
      'Врач',
    ])
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Номер',
      'Узел',
    ])
    expect(screen.getAllByRole('row').map((row) => row.textContent)).toEqual([
      'НомерУзел',
      '1Выбор',
      '2Выбор',
    ])
    await expectNoA11yViolations(container)
  })
})
