import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Banner } from './index'

const RETRY = <path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4" />

describe('Banner', () => {
  it('сообщение о карте вежливо и одно действие', async () => {
    const user = userEvent.setup()
    const retry = vi.fn()
    const { container } = render(
      <Banner icon={RETRY} action={{ label: 'Повторить', run: retry }}>
        Кабинет не получает новые правки с 10:42: данные могли устареть
      </Banner>,
    )
    const banner = screen.getByRole('status')
    expect(banner).toHaveTextContent(
      'Кабинет не получает новые правки с 10:42: данные могли устареть',
    )
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(retry).toHaveBeenCalledOnce()
    await expectNoA11yViolations(container)
  })

  it('без действия — только сообщение', () => {
    render(<Banner icon={RETRY}>Нет связи с сервером</Banner>)
    expect(screen.getByRole('status')).toHaveTextContent('Нет связи с сервером')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
