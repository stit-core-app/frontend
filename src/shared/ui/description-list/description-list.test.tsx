import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { DescriptionList } from './description-list'

describe('DescriptionList', () => {
  it('пары в порядке экрана, пустых нет', async () => {
    const { container } = render(
      <DescriptionList
        items={[
          { label: 'Целевая система', value: 'Сеть клиник' },
          { label: 'Позиция', value: '' },
          { label: 'Перспектива', value: null },
          { label: 'Авторы', value: 'КПО' },
        ]}
      />,
    )

    const terms = screen.getAllByRole('term').map((term) => term.textContent)
    expect(terms).toEqual(['Целевая система', 'Авторы'])
    const values = screen.getAllByRole('definition').map((value) => value.textContent)
    expect(values).toEqual(['Сеть клиник', 'КПО'])
    await expectNoA11yViolations(container)
  })

  it('рядом — та же разметка подписей и значений', () => {
    render(
      <DescriptionList
        layout="row"
        items={[
          { label: 'Ряд', value: 'основной' },
          { label: 'Ряд', value: 'запасной' },
        ]}
      />,
    )

    expect(screen.getAllByRole('term')).toHaveLength(2)
    const values = screen.getAllByRole('definition').map((value) => value.textContent)
    expect(values).toEqual(['основной', 'запасной'])
  })

  it('все значения пусты — списка нет', () => {
    const { container } = render(<DescriptionList items={[{ label: 'Контекст', value: '' }]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
