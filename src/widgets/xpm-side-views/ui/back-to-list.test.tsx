import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SideView } from '../config/views'
import { BackToList, SideViewReturnContext } from './back-to-list'

function setup(from: SideView | null, view?: SideView) {
  const open = vi.fn()
  const user = userEvent.setup()
  render(
    <SideViewReturnContext value={{ from, open }}>
      {view ? <BackToList view={view} /> : <BackToList />}
    </SideViewReturnContext>,
  )
  return { open, user }
}

describe('BackToList', () => {
  it('элемент открыли из списка — «←» с его именем ведёт назад к нему', async () => {
    const { open, user } = setup('comments')

    const back = screen.getByRole('button', { name: 'Назад: Комментарии карты' })
    expect(back).toHaveTextContent('Комментарии карты')
    await user.click(back)

    expect(open).toHaveBeenCalledWith('comments')
  })

  it('открыли не из списка — «←» нет; список, к которому панель ведёт всегда, — есть', async () => {
    setup(null)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    const { open, user } = setup(null, 'findings')
    await user.click(screen.getByRole('button', { name: 'Назад: Что разобрать' }))
    expect(open).toHaveBeenCalledWith('findings')
  })

  it('открыли из списка — «←» к нему, даже если у панели свой список', async () => {
    const { open, user } = setup('comments', 'findings')

    await user.click(screen.getByRole('button', { name: 'Назад: Комментарии карты' }))

    expect(open).toHaveBeenCalledWith('comments')
  })

  it('вне страницы карты — «←» нет', () => {
    render(<BackToList view="findings" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
