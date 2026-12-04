import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type XpmMap, XpmMapSchema } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { SidePanel, SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import { filterView, writeChoices } from '../model/filter'
import { useChannelFilter } from '../model/use-channel-filter'
import { ChannelFilter } from './channel-filter'

const MAP: XpmMap = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Карта', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'a', name: 'Пациент', kind: 'актор' }],
  channels: [
    { id: 'site', name: 'Сайт', note: 'запись онлайн' },
    { id: 'mail', name: 'Почта' },
    { id: 'fax', name: 'Факс' },
  ],
  nodes: [
    {
      id: '1',
      type: 'point',
      lane: 'a',
      name: 'Письмо',
      in: [{ text: 'Письмо', channel: 'mail' }],
    },
    { id: '2', type: 'point', lane: 'a', name: 'Запись', channels: ['site'] },
    { id: '3', type: 'point', lane: 'a', name: 'Звонок' },
    { id: '4', type: 'point', lane: 'a', name: 'Факс', out: [{ text: 'Бланк', channel: 'fax' }] },
  ],
})

const look = (channel: { id: string; name: string }) => ({
  word: channel.name.toUpperCase(),
  icon: `M${channel.id.length} 0`,
})

function Harness({
  place,
  quiet = false,
  frame = true,
  onRoom = () => undefined,
}: {
  place: string
  quiet?: boolean
  frame?: boolean
  onRoom?: (width: number) => void
}) {
  const filter = useChannelFilter(place, MAP)
  const view = filterView(MAP, filter.choices, null)
  return (
    <>
      <section aria-label="окно карты" />
      <ChannelFilter
        map={MAP}
        choices={filter.choices}
        view={view}
        look={look}
        quiet={quiet}
        onChange={filter.choose}
        frameOf={() => (frame ? screen.getByRole('region', { name: 'окно карты' }) : null)}
        onRoom={onRoom}
      />
      <output aria-label="ярко">{view.on ? [...view.pass].join(' ') : 'все'}</output>
      <button type="button">мимо</button>
    </>
  )
}

let places = 0
function setup(props: Partial<Parameters<typeof Harness>[0]> = {}) {
  places += 1
  const place = `p/${places}`
  const view = render(<Harness place={place} {...props} />)
  return {
    ...view,
    place,
    user: userEvent.setup(),
    chip: () => screen.getByRole('button', { name: /^(Выделить узлы по каналам|Каналы: выбрано)/ }),
    dialog: () => screen.getByRole('dialog', { name: 'Каналы карты' }),
    lit: () => screen.getByRole('status', { name: 'ярко' }).textContent,
  }
}

describe('плашка «Каналы»', () => {
  it('закрыта: слово, имя для чтеца и подсказка; окна нет', async () => {
    const { chip, container } = setup()

    expect(chip()).toHaveTextContent('Каналы')
    expect(chip()).toHaveAttribute('aria-expanded', 'false')
    expect(chip()).toHaveAttribute(
      'data-tip',
      'Узлы с выбранными каналами — ярко, остальные — бледнее. Карта не меняется',
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('открывает окно: каналы строками с числом узлов, без кнопок направлений; фокус — на первой строке', async () => {
    const { chip, dialog, user, container } = setup()

    await user.click(chip())

    expect(chip()).toHaveAttribute('aria-expanded', 'true')
    expect(chip()).toHaveAttribute('aria-controls', dialog().id)
    const rows = [
      within(dialog()).getByRole('button', { name: 'Сайт' }),
      within(dialog()).getByRole('button', { name: 'Почта' }),
      within(dialog()).getByRole('button', { name: 'Факс' }),
    ]
    expect(rows.map((row) => row.textContent)).toEqual(['САЙТ1', 'ПОЧТА1', 'ФАКС1'])
    expect(rows[0]).toHaveAttribute('data-tip', 'Канал: Сайт — запись онлайн')
    expect(within(dialog()).queryByRole('group', { name: 'Почта' })).not.toBeInTheDocument()
    expect(
      within(dialog()).getByText('Выберите канал и направление — остальные узлы станут бледнее'),
    ).toBeInTheDocument()
    expect(within(dialog()).getByRole('button', { name: 'Сбросить' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(rows[0]).toHaveFocus()
    await expectNoA11yViolations(container)
  })

  it('направления открываются только у выбранного канала и только доступные; с одним направлением их нет', async () => {
    const { chip, dialog, user, lit, container } = setup()
    await user.click(chip())

    await user.click(within(dialog()).getByRole('button', { name: 'Сайт' }))
    expect(lit()).toBe('2')
    expect(within(dialog()).queryByRole('group', { name: 'Сайт' })).not.toBeInTheDocument()
    expect(
      within(dialog()).queryByRole('button', { name: 'Сайт — на вход' }),
    ).not.toBeInTheDocument()

    await user.click(within(dialog()).getByRole('button', { name: 'Почта' }))
    const mailDirs = within(dialog()).getByRole('group', { name: 'Почта' })
    expect(within(mailDirs).getByRole('button', { name: 'Почта — на вход' })).toHaveAttribute(
      'data-tip',
      'Узлы, куда приходит по этому каналу',
    )
    expect(
      within(mailDirs).getByRole('button', { name: 'Почта — любое направление' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(mailDirs).queryByRole('button', { name: 'Почта — на выход' }),
    ).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('выбор: узлы с каналом ярко, плашка с числом, выбранное — плашкой с крестиком, строка состояния', async () => {
    const { chip, dialog, user, lit } = setup()
    await user.click(chip())

    await user.click(within(dialog()).getByRole('button', { name: 'Почта' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Почта — на вход' }))

    expect(lit()).toBe('1')
    expect(within(dialog()).getByRole('button', { name: 'Почта' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(dialog()).getByRole('button', { name: 'Почта — на вход' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const chosen = within(dialog()).getByRole('group', { name: 'Выбранные каналы' })
    expect(chosen).toHaveTextContent('ПОЧТАвход')
    expect(
      within(chosen).getByRole('button', { name: 'Снять: Почта — на вход' }),
    ).toBeInTheDocument()
    expect(within(dialog()).getByRole('status')).toHaveTextContent('Узлов с этими каналами: 1 из 4')
    expect(chip()).toHaveAccessibleName('Каналы: выбрано 1, узлов с ними: 1 из 4')
    expect(chip()).toHaveTextContent('Каналы1')

    await user.click(within(dialog()).getByRole('button', { name: 'Сайт' }))
    expect(lit()).toBe('1 2')
    expect(chosen).toHaveTextContent('ПОЧТАвходСАЙТ')
  })

  it('повторное нажатие на строку или активное направление снимает выбор, «Сбросить» снимает всё', async () => {
    const { chip, dialog, user, lit } = setup()
    await user.click(chip())
    const mail = within(dialog()).getByRole('button', { name: 'Почта' })

    await user.click(mail)
    expect(lit()).toBe('1')
    await user.click(within(dialog()).getByRole('button', { name: 'Почта — любое направление' }))
    expect(lit()).toBe('все')
    expect(mail).toHaveFocus()

    await user.click(mail)
    await user.click(mail)
    expect(lit()).toBe('все')

    await user.click(mail)
    await user.click(within(dialog()).getByRole('button', { name: 'Сбросить' }))
    expect(lit()).toBe('все')
    expect(within(dialog()).getByRole('status')).toBeEmptyDOMElement()

    // Без выбора «Сбросить» недоступна: нажатие ничего не меняет.
    await user.click(within(dialog()).getByRole('button', { name: 'Сбросить' }))
    expect(lit()).toBe('все')
  })

  it('крестик снимает выбор: фокус — на следующий крестик, после последнего — на первую строку', async () => {
    const { chip, dialog, user, lit } = setup()
    await user.click(chip())
    await user.click(within(dialog()).getByRole('button', { name: 'Сайт' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Почта' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Почта — на вход' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Факс' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Факс — на выход' }))

    await user.click(within(dialog()).getByRole('button', { name: 'Снять: Почта — на вход' }))
    expect(lit()).toBe('2 4')
    expect(within(dialog()).getByRole('button', { name: 'Снять: Факс — на выход' })).toHaveFocus()

    await user.click(within(dialog()).getByRole('button', { name: 'Снять: Факс — на выход' }))
    expect(
      within(dialog()).getByRole('button', { name: 'Снять: Сайт — любое направление' }),
    ).toHaveFocus()

    await user.click(
      within(dialog()).getByRole('button', { name: 'Снять: Сайт — любое направление' }),
    )
    expect(lit()).toBe('все')
    expect(within(dialog()).getByRole('button', { name: 'Сайт' })).toHaveFocus()
  })

  it('выбор, которому после правки карты не подошёл ни один узел, — «Ни один узел не подходит»', async () => {
    places += 1
    const place = `p/${places}`
    // Сайт был входом узла; правка оставила его только среди каналов узла.
    writeChoices(place, [{ id: 'site', dir: 'in' }])
    render(<Harness place={place} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /^Каналы: выбрано/ }))

    expect(screen.getByRole('status', { name: 'ярко' })).toHaveTextContent(/^$/)
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent(
      'Ни один узел не подходит',
    )
  })

  it('Esc закрывает окно и возвращает фокус на плашку; второй раз плашка открывает его снова', async () => {
    const { chip, user } = setup()
    await user.click(chip())

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chip()).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'Каналы карты' })).toBeInTheDocument()
    await user.click(chip())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Esc окна не доходит до шагов Esc кабинета', async () => {
    const { chip, user } = setup()
    const outer = vi.fn()
    document.addEventListener('keydown', (event) => void outer(event.defaultPrevented), {
      once: true,
    })
    await user.click(chip())

    await user.keyboard('{Escape}')

    expect(outer).toHaveBeenCalledWith(true)
  })

  it('другие клавиши окно не закрывают', async () => {
    const { chip, user } = setup()
    await user.click(chip())

    await user.keyboard('{ArrowDown}')

    expect(screen.getByRole('dialog', { name: 'Каналы карты' })).toBeInTheDocument()
  })

  it('нажатие мимо и уход фокуса закрывают окно; нажатие внутри — нет', async () => {
    const { chip, dialog, user } = setup()
    await user.click(chip())
    await user.click(within(dialog()).getByRole('heading', { name: 'Каналы карты' }))
    expect(dialog()).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'мимо' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(chip())
    act(() => screen.getByRole('button', { name: 'мимо' }).focus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('в режиме правки окна нет, и плашка его не открывает', async () => {
    const { chip, user, rerender, place } = setup()
    await user.click(chip())

    rerender(<Harness place={place} quiet />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chip()).toHaveAttribute('aria-expanded', 'false')
  })

  it('выбор помнит вкладка: после нового показа карты он на месте', async () => {
    const { chip, dialog, user, unmount, place, lit } = setup()
    await user.click(chip())
    await user.click(within(dialog()).getByRole('button', { name: 'Почта' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Почта — на вход' }))
    unmount()

    render(<Harness place={place} />)

    expect(lit()).toBe('1')
  })

  it('место плашки: её ширина с зазорами — полосе этапов, после неё — ноль; край — левее полосы прокрутки', () => {
    const onRoom = vi.fn()
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(90)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(75)
    const { unmount, container } = setup({ onRoom })

    expect(onRoom).toHaveBeenLastCalledWith(106)
    const { innerHTML: html } = container
    expect(html).toContain('--flt-gutter: 15px;')
    expect(html).toContain('--flt-cover: 0px;')
    unmount()
    expect(onRoom).toHaveBeenLastCalledWith(0)
  })

  it('панель спрятана — плашка встаёт левее её язычка, с тем же просветом, что от открытой', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(32)
    const { container } = render(
      <SidePanelProvider>
        <Harness place="язычок" />
        <SidePanel label="Элемент карты" title="Точка" open={false} onOpenChange={() => undefined}>
          <p>Тело панели</p>
        </SidePanel>
        <SidePanelSlot />
      </SidePanelProvider>,
    )

    expect(container.innerHTML).toContain('--flt-cover: 32px;')
  })

  it('без окна карты плашка стоит у края', () => {
    const { container } = setup({ frame: false })

    expect(container.innerHTML).not.toContain('--flt-gutter')
  })

  it('нажатие с клавиатуры на крестик — то же, что мышью', async () => {
    const { chip, dialog, user, lit } = setup()
    await user.click(chip())
    await user.click(within(dialog()).getByRole('button', { name: 'Почта' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Почта — на вход' }))

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Снять: Почта — на вход' }))

    expect(lit()).toBe('все')
  })
})
