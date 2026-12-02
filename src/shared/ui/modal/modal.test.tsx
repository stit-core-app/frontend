import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { ConfirmModal, Modal } from './index'

function NewMap() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Добавить карту
      </button>
      <Modal
        open={open}
        title="Новая карта"
        onClose={close}
        footer={
          <>
            <button type="button" onClick={close}>
              Отмена
            </button>
            <button type="button">Добавить</button>
          </>
        }
      >
        <button type="button">Как назвать карту</button>
        <label>
          Имя <input />
        </label>
        <label>
          Описание <textarea />
        </label>
      </Modal>
    </>
  )
}

describe('Modal', () => {
  it('фокус — в первое поле, Tab не выходит из окна, лист под ним недоступен', async () => {
    const user = userEvent.setup()
    const { container } = render(<NewMap />)
    await user.click(screen.getByRole('button', { name: 'Добавить карту' }))

    const dialog = screen.getByRole('dialog', { name: 'Новая карта' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(within(dialog).getByRole('textbox', { name: 'Имя' })).toHaveFocus()
    expect(container).toHaveAttribute('inert')

    await user.tab()
    await user.tab()
    await user.tab()
    expect(within(dialog).getByRole('button', { name: 'Добавить' })).toHaveFocus()
    await user.tab()
    expect(within(dialog).getByRole('button', { name: 'Как назвать карту' })).toHaveFocus()
    await user.tab({ shift: true })
    expect(within(dialog).getByRole('button', { name: 'Добавить' })).toHaveFocus()
    await expectNoA11yViolations(dialog)
  })

  it('Esc и «Отмена» закрывают окно, фокус возвращается на кнопку, которая его открыла', async () => {
    const user = userEvent.setup()
    const { container } = render(<NewMap />)
    const opener = screen.getByRole('button', { name: 'Добавить карту' })

    await user.click(opener)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    expect(container).not.toHaveAttribute('inert')

    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })
})

describe('ConfirmModal', () => {
  it('заголовок и текст читаются вместе, фокус — на «Отмене», главное действие — справа', async () => {
    const user = userEvent.setup()
    const confirmed = vi.fn()
    const cancelled = vi.fn()
    render(
      <ConfirmModal
        open
        title="Удалить карту?"
        confirm="Удалить карту"
        cancel="Отмена"
        onConfirm={confirmed}
        onCancel={cancelled}
      >
        <p>Карта и её подготовка уйдут из проекта.</p>
        <p>Вернуть можно из архива.</p>
      </ConfirmModal>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Удалить карту?' })
    expect(dialog).toHaveAccessibleDescription(/^Карта и её подготовка уйдут из проекта\./)
    const buttons = within(dialog).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['Отмена', 'Удалить карту'])
    expect(buttons[0]).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(cancelled).toHaveBeenCalledOnce()
    await user.click(within(dialog).getByRole('button', { name: 'Удалить карту' }))
    expect(confirmed).toHaveBeenCalledOnce()
    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }))
    expect(cancelled).toHaveBeenCalledTimes(2)
    await expectNoA11yViolations(dialog)
  })

  it('безопасный выбор — главной кнопкой: фокус на нём, и Esc — тоже он', async () => {
    const user = userEvent.setup()
    const stay = vi.fn()
    const leave = vi.fn()
    render(
      <ConfirmModal
        open
        title="Уйти без правки?"
        confirm="Остаться"
        onConfirm={stay}
        cancel="Уйти без правки"
        onCancel={leave}
        onClose={stay}
        focus="confirm"
      >
        <p>Правку не записали. Если уйти сейчас, она пропадёт</p>
      </ConfirmModal>,
    )
    expect(screen.getByRole('button', { name: 'Остаться' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(stay).toHaveBeenCalledOnce()
    expect(leave).not.toHaveBeenCalled()
  })
})
