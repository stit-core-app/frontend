import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Button } from './button'

describe('Button', () => {
  it('по умолчанию — кнопка действия: в форме нажатие её не отправляет', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const onSubmit = vi.fn()
    const { container } = render(
      <form
        aria-label="Описание карты"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <Button onClick={onClick}>Изменить</Button>
      </form>,
    )

    await user.click(screen.getByRole('button', { name: 'Изменить' }))
    expect(onClick).toHaveBeenCalledOnce()
    expect(onSubmit).not.toHaveBeenCalled()
    await expectNoA11yViolations(container)
  })

  it('кнопка отправки отправляет форму', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(
      <form
        aria-label="Вход"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <Button variant="primary" type="submit">
          Войти
        </Button>
      </form>,
    )

    await user.click(screen.getByRole('button', { name: 'Войти' }))
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it.each(['primary', 'secondary', 'tertiary'] as const)(
    '%s — недоступная не нажимается',
    async (variant) => {
      const user = userEvent.setup()
      const onClick = vi.fn()
      render(
        <Button variant={variant} disabled onClick={onClick}>
          Подтвердить
        </Button>,
      )

      const button = screen.getByRole('button', { name: 'Подтвердить' })
      expect(button).toBeDisabled()
      await user.click(button)
      expect(onClick).not.toHaveBeenCalled()
    },
  )

  it('загрузка: нажать нельзя, но кнопка в фокусе и с прежним именем', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    const onClick = vi.fn()
    render(
      <form
        aria-label="Вход"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <Button variant="primary" type="submit" loading onClick={onClick}>
          Войти
        </Button>
      </form>,
    )

    const button = screen.getByRole('button', { name: 'Войти' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toBeEnabled()
    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onClick).not.toHaveBeenCalled()
    expect(button).toHaveFocus()
  })
})
