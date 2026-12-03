import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Tabs, tabId } from './tabs'

type Tab = 'active' | 'archived' | 'all'

function Harness({ start = 'active' as Tab }) {
  const [selected, setSelected] = useState<Tab>(start)
  return (
    <>
      <h1 id="title">Проекты</h1>
      <Tabs
        labelledBy="title"
        panel="panel"
        selected={selected}
        onSelect={setSelected}
        items={[
          { id: 'active', title: 'В работе' },
          { id: 'archived', title: 'В архиве' },
          { id: 'all', title: 'Все' },
        ]}
      />
      <div role="tabpanel" id="panel" aria-labelledby={tabId('panel', selected)}>
        {selected}
      </div>
    </>
  )
}

describe('Tabs', () => {
  it('ряд назван заголовком; выбрана одна вкладка, в порядке Tab — только она; щелчок выбирает другую', async () => {
    const user = userEvent.setup()
    const { container } = render(<Harness />)

    expect(screen.getByRole('tablist', { name: 'Проекты' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'В работе' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'В архиве' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tab', { name: 'В работе' })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tab', { name: 'В архиве' })).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('tabpanel', { name: 'В работе' })).toHaveTextContent('active')
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('tab', { name: 'В архиве' }))
    expect(screen.getByRole('tab', { name: 'В архиве' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'В архиве' })).toHaveTextContent('archived')
  })

  it('стрелки выбирают соседнюю и ставят на неё фокус, с края — по кругу; Home и End — крайние', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const tab = (name: string) => screen.getByRole('tab', { name })

    await user.click(tab('В работе'))
    await user.keyboard('{ArrowRight}')
    expect(tab('В архиве')).toHaveFocus()
    expect(tab('В архиве')).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(tab('В работе')).toHaveFocus()

    await user.keyboard('{ArrowLeft}')
    expect(tab('Все')).toHaveFocus()
    expect(tab('Все')).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Home}')
    expect(tab('В работе')).toHaveFocus()
    await user.keyboard('{End}')
    expect(tab('Все')).toHaveFocus()
    expect(tab('Все')).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{PageDown}')
    expect(tab('Все')).toHaveFocus()
    expect(tab('Все')).toHaveAttribute('aria-selected', 'true')
  })
})
