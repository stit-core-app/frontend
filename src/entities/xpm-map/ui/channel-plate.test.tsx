import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { ChannelPlate } from './channel-plate'

describe('ChannelPlate', () => {
  it('у входа знак слева, у выхода — справа, у канала в действии знака нет; подсказка — у плашки', async () => {
    const { container } = render(
      <p>
        <ChannelPlate word="Почта" side="in" tip="Вход по каналу: Почта" /> талон;{' '}
        <ChannelPlate word="Сайт" side="out" tip="Выход по каналу: Сайт" /> запись; по{' '}
        <ChannelPlate word="почте" tip="Канал: Почта" />
      </p>,
    )

    const entry = screen.getByText('Почта')
    expect(entry).toHaveAttribute('data-side', 'in')
    expect(entry).toHaveAttribute('data-tip', 'Вход по каналу: Почта')
    // Вход — стрелка в черту, «→|»: знак первым.
    expect(entry.innerHTML).toMatch(/^<svg[^>]*><path d="M14 12l-10 0[^"]*"><\/path><\/svg>Почта$/)
    const exit = screen.getByText('Сайт')
    expect(exit).toHaveAttribute('data-side', 'out')
    // Выход — стрелка из черты, «|→»: знак за словом.
    expect(exit.innerHTML).toMatch(/^Сайт<svg[^>]*><path d="M20 12l-10 0[^"]*"><\/path><\/svg>$/)
    const action = screen.getByText('почте')
    expect(action).not.toHaveAttribute('data-side')
    expect(action).toHaveAttribute('data-tip', 'Канал: Почта')
    expect(action.innerHTML).toBe('почте')
    await expectNoA11yViolations(container)
  })
})
