import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRemoveKey } from './remove'

function Harness({ remove }: { remove: (() => Promise<void>) | null }) {
  useRemoveKey(remove)
  return (
    <>
      <button type="button">Знак</button>
      <textarea aria-label="Имя точки" />
      <input aria-label="Поиск" />
    </>
  )
}

function setup(remove: (() => Promise<void>) | null = vi.fn().mockResolvedValue(undefined)) {
  render(<Harness remove={remove} />)
  return { remove, user: userEvent.setup() }
}

describe('Delete удаляет выбранный знак', () => {
  it('голый Delete вне поля — удаляет, событие гасит', async () => {
    const { remove, user } = setup()
    const seen = vi.fn()
    document.addEventListener('keydown', (event) => {
      seen(event.defaultPrevented)
    })
    screen.getByRole('button', { name: 'Знак' }).focus()

    await user.keyboard('{Delete}')
    expect(remove).toHaveBeenCalledOnce()
    expect(seen).toHaveBeenLastCalledWith(true)
  })

  it.each([
    ['Ctrl', '{Control>}{Delete}{/Control}'],
    ['Cmd', '{Meta>}{Delete}{/Meta}'],
    ['Alt', '{Alt>}{Delete}{/Alt}'],
    ['Shift', '{Shift>}{Delete}{/Shift}'],
    ['Backspace', '{Backspace}'],
  ])('%s — не удаляет', async (_, keys) => {
    const { remove, user } = setup()
    screen.getByRole('button', { name: 'Знак' }).focus()
    await user.keyboard(keys)
    expect(remove).not.toHaveBeenCalled()
  })

  it.each(['Имя точки', 'Поиск'])('в поле «%s» клавиша у поля', async (name) => {
    const { remove, user } = setup()
    screen.getByRole('textbox', { name }).focus()
    await user.keyboard('{Delete}')
    expect(remove).not.toHaveBeenCalled()
  })

  it('удалять нечего — клавиша ничего не делает', async () => {
    const { user } = setup(null)
    const seen = vi.fn()
    document.addEventListener('keydown', (event) => {
      seen(event.defaultPrevented)
    })
    screen.getByRole('button', { name: 'Знак' }).focus()
    await user.keyboard('{Delete}')
    expect(seen).toHaveBeenLastCalledWith(false)
  })
})
