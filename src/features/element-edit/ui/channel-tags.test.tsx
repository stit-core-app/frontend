import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { ChannelTags } from './channel-tags'

const CHANNELS = [
  { id: 'site', name: 'Сайт' },
  { id: 'phone', name: 'Телефон' },
  { id: 'sms', name: 'СМС' },
  { id: 'email', name: 'Почта' },
]

function setup(value: readonly string[], focus = false) {
  const onPick = vi.fn()
  const onCreate = vi.fn()
  const onLeave = vi.fn()
  const view = render(
    <>
      <ChannelTags
        channels={CHANNELS}
        value={value}
        focus={focus}
        onPick={onPick}
        onCreate={onCreate}
        onLeave={onLeave}
      />
      <button type="button">Дальше</button>
    </>,
  )
  const field = screen.getByRole('combobox', { name: 'Каналы' })
  return { ...view, field, onPick, onCreate, onLeave, user: userEvent.setup() }
}

const options = () => screen.queryAllByRole('option').map((option) => option.textContent)

describe('каналы точки', () => {
  it('плашки по именам каналов карты, канал не с карты — его id; пустое поле зовёт выбрать канал', async () => {
    const { container, field } = setup(['phone', 'fax'])
    expect(screen.getAllByRole('listitem').map((tag) => tag.textContent)).toEqual([
      'Телефон',
      'fax',
    ])
    expect(field).not.toHaveAttribute('placeholder', 'Канал')
    await expectNoA11yViolations(container)
  })

  it('открыли «+» — курсор в поле; ввод отбирает каналы карты, которых у точки нет; стрелка и Enter — к точке', async () => {
    const { field, user, onPick } = setup(['site'], true)
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('placeholder', '')

    await user.click(field)
    expect(options()).toEqual(['Телефон', 'СМС', 'Почта'])
    await user.keyboard('т')
    expect(options()).toEqual(['Телефон', 'Почта'])
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(field).toHaveAttribute('aria-activedescendant')
    await user.keyboard('{Enter}')
    expect(onPick).toHaveBeenCalledExactlyOnceWith(['site', 'email'])
    expect(field).toHaveValue('')
    expect(field).toHaveAttribute('aria-expanded', 'false')
  })

  it('нажатие на пункт ставит канал; фокус остаётся в поле', async () => {
    const { field, user, onPick } = setup([])
    expect(field).toHaveAttribute('placeholder', 'Канал')
    await user.click(field)
    await user.click(screen.getByRole('option', { name: 'СМС' }))
    expect(onPick).toHaveBeenCalledExactlyOnceWith(['sms'])
    expect(field).toHaveFocus()
  })

  it('Enter по имени: канал карты с этим именем — к точке, новое имя — новый канал, уже у точки — ничего', async () => {
    const { field, user, onPick, onCreate } = setup(['site'])
    await user.type(field, '  почта {Enter}')
    expect(onPick).toHaveBeenCalledExactlyOnceWith(['site', 'email'])
    await user.type(field, 'Телеграм{Enter}')
    expect(onCreate).toHaveBeenCalledExactlyOnceWith('Телеграм')
    await user.type(field, 'сайт{Enter}')
    expect(field).toHaveValue('')
    expect(onPick).toHaveBeenCalledOnce()
    expect(onCreate).toHaveBeenCalledOnce()
  })

  it('уход из поля с именем ставит канал и говорит, что ушли', async () => {
    const { field, user, onCreate, onLeave } = setup([])
    await user.type(field, 'Телеграм')
    await user.tab()
    expect(onCreate).toHaveBeenCalledExactlyOnceWith('Телеграм')
    expect(onLeave).toHaveBeenCalledExactlyOnceWith('leave')
  })

  it('Backspace в пустом поле снимает последний канал; Esc — список, текст, потом выход с клавиатуры', async () => {
    const { field, user, onPick, onLeave } = setup(['site', 'phone'])
    await user.click(field)
    await user.keyboard('{Backspace}')
    expect(onPick).toHaveBeenCalledExactlyOnceWith(['site'])

    await user.keyboard('с{Backspace}')
    expect(onPick).toHaveBeenCalledOnce()
    await user.keyboard('с')
    expect(field).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(field).toHaveValue('с')
    await user.keyboard('{Escape}')
    expect(field).toHaveValue('')
    expect(onLeave).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onLeave).toHaveBeenCalledExactlyOnceWith('escape')
  })

  it('«×» снимает канал: под фокусом «×» вставшего на его место, у последнего — поле', async () => {
    const { field, user, onPick, rerender } = setup(['site', 'phone'])
    const first = screen.getByRole('button', { name: 'Удалить из раздела: Сайт' })
    await user.click(first)
    expect(onPick).toHaveBeenLastCalledWith(['phone'])
    rerender(
      <ChannelTags
        channels={CHANNELS}
        value={['phone']}
        focus={false}
        onPick={onPick}
        onCreate={vi.fn()}
        onLeave={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Удалить из раздела: Телефон' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: Телефон' }))
    expect(onPick).toHaveBeenLastCalledWith([])
    expect(field).toHaveFocus()
  })
})
