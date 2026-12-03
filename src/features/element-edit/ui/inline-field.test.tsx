import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { InlineField } from './inline-field'

function setup(props: Partial<Parameters<typeof InlineField>[0]> = {}) {
  const onCommit = vi.fn()
  const onLeave = vi.fn()
  const view = render(
    <>
      <InlineField
        label="Имя точки"
        value="Выбор"
        onCommit={onCommit}
        onLeave={onLeave}
        {...props}
      />
      <button type="button">Дальше</button>
    </>,
  )
  const field = screen.getByRole('textbox', { name: 'Имя точки' })
  return { ...view, onCommit, onLeave, field, user: userEvent.setup() }
}

describe('поле на месте', () => {
  it('Enter пишет без пробелов по краям; Shift+Enter — новая строка; то же значение не пишется', async () => {
    const { user, field, onCommit, container } = setup()
    await expectNoA11yViolations(container)

    await user.click(field)
    await user.keyboard('{Enter}')
    expect(onCommit).not.toHaveBeenCalled()

    await user.clear(field)
    await user.type(field, '  Выбор врача ')
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(field).toHaveValue('  Выбор врача \n')
    await user.keyboard('{Enter}')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('Выбор врача')
    expect(field).toHaveFocus()
  })

  it('уход из поля пишет и говорит, что из поля ушли', async () => {
    const { user, field, onCommit, onLeave } = setup()

    await user.click(field)
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
    expect(onLeave).toHaveBeenCalledOnce()

    await user.type(field, '!')
    await user.tab()
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('Выбор!')
    expect(onLeave).toHaveBeenCalledTimes(2)
  })

  it('Esc возвращает записанное и событие гасит, второй Esc выходит из поля', async () => {
    const { user, field, onCommit } = setup()
    const seen = vi.fn()

    await user.type(field, ' врача')
    document.addEventListener(
      'keydown',
      (event) => {
        seen(event.defaultPrevented)
      },
      { once: true },
    )
    await user.keyboard('{Escape}')
    expect(field).toHaveValue('Выбор')
    expect(field).toHaveFocus()
    expect(seen).toHaveBeenCalledWith(true)

    await user.keyboard('{Escape}')
    expect(field).not.toHaveFocus()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('обязательное пустое не пишется: рамка, значок и что сделать; Esc возвращает имя', async () => {
    const { user, field, onCommit, container } = setup({ required: 'Укажите имя точки' })

    await user.clear(field)
    await user.keyboard('{Enter}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription('Укажите имя точки')
    await expectNoA11yViolations(container)

    await user.keyboard('{Escape}')
    expect(field).toHaveValue('Выбор')
    expect(field).toHaveAttribute('aria-invalid', 'false')
    expect(field).not.toHaveAccessibleDescription()
  })

  it('необязательное пустое пишется пустой строкой — поле снимают', async () => {
    const { user, field, onCommit } = setup()
    await user.clear(field)
    await user.keyboard('{Enter}')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('')
  })

  it('длиннее предела не пишется: рамка и что сделать; ровно предел пишется', async () => {
    const { user, field, onCommit } = setup({
      value: '',
      limit: { max: 5, error: 'Сократите до 5 знаков' },
    })

    await user.type(field, 'полисы{Enter}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription('Сократите до 5 знаков')

    await user.keyboard('{Backspace}{Enter}')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('полис')
    expect(field).toHaveAttribute('aria-invalid', 'false')
  })

  it('что сделать уходит, когда в поле снова записанное', async () => {
    const { user, field, onCommit } = setup({ required: 'Укажите имя точки' })

    await user.clear(field)
    await user.keyboard('{Enter}')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    await user.type(field, 'Выбор{Enter}')
    expect(field).toHaveAttribute('aria-invalid', 'false')
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('значение пришло извне — поле показывает его; открыли нажатием — курсор в поле', () => {
    const { field, rerender, onCommit } = setup()
    expect(field).not.toHaveFocus()

    rerender(<InlineField label="Имя точки" value="Приём" focus onCommit={onCommit} />)
    expect(field).toHaveValue('Приём')
    expect(field).toHaveFocus()
  })
})

describe('поле нового пункта', () => {
  function fresh(props: Partial<Parameters<typeof InlineField>[0]> = {}) {
    const onClose = vi.fn()
    return { ...setup({ value: '', focus: true, onClose, ...props }), onClose }
  }

  it('Enter пишет и закрывает поле с клавиатуры; уход после этого второй раз не пишет', async () => {
    const { user, field, onCommit, onClose } = fresh()
    expect(field).toHaveFocus()

    await user.keyboard('полис{Enter}')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('полис')
    expect(onClose).toHaveBeenCalledExactlyOnceWith('enter')
    await user.tab()
    expect(onCommit).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('Esc убирает поле без записи, даже с текстом', async () => {
    const { user, onCommit, onClose } = fresh()
    const seen = vi.fn()

    await user.keyboard('полис')
    document.addEventListener(
      'keydown',
      (event) => {
        seen(event.defaultPrevented)
      },
      { once: true },
    )
    await user.keyboard('{Escape}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledExactlyOnceWith('escape')
    expect(seen).toHaveBeenCalledWith(true)
  })

  it('уход ни с чем закрывает без записи', async () => {
    const { user, onCommit, onClose } = fresh()
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledExactlyOnceWith('leave')
  })

  it('уход с текстом пишет и закрывает', async () => {
    const { user, onCommit, onClose } = fresh()
    await user.keyboard('полис')
    await user.tab()
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('полис')
    expect(onClose).toHaveBeenCalledExactlyOnceWith('leave')
  })

  it('обязательное: Enter на пустом — что сделать, поле остаётся; уход с пустым его убирает', async () => {
    const { user, field, onCommit, onClose } = fresh({ required: 'Укажите, что мешает' })
    await user.keyboard('{Enter}')
    expect(field).toHaveAccessibleDescription('Укажите, что мешает')
    expect(onClose).not.toHaveBeenCalled()

    await user.tab()
    expect(onClose).toHaveBeenCalledExactlyOnceWith('leave')
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('длиннее предела: уход поле не закрывает — текст остаётся с тем, что сделать', async () => {
    const { user, field, onCommit, onClose } = fresh({
      limit: { max: 3, error: 'Сократите до 3 знаков' },
    })
    await user.keyboard('полис')
    await user.tab()
    expect(onCommit).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(field).toHaveValue('полис')
    expect(field).toHaveAccessibleDescription('Сократите до 3 знаков')
  })
})
