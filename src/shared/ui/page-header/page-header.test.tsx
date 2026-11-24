import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { PageHeader } from './page-header'

describe('PageHeader', () => {
  it('заголовок страницы — единственный h1', () => {
    render(<PageHeader title="Задачи" />)

    expect(screen.getByRole('heading', { level: 1, name: 'Задачи' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.queryByRole('paragraph')).not.toBeInTheDocument()
  })

  it('показывает описание и действия, когда они переданы', () => {
    render(
      <PageHeader
        title="Задачи"
        description="Список дел"
        actions={<button type="button">Создать</button>}
      />,
    )

    expect(screen.getByText('Список дел')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Создать' })).toBeInTheDocument()
  })

  it('не имеет axe-нарушений', async () => {
    const { container } = render(
      <PageHeader
        title="Задачи"
        description="Список дел"
        actions={<button type="button">Создать</button>}
      />,
    )
    await expectNoA11yViolations(container)
  })
})
