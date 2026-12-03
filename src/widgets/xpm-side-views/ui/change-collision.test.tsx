import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { ChangeCollision, type Collision, placeValue, stampWords } from './change-collision'

const pad = (part: number) => String(part).padStart(2, '0')
const now = new Date()
// Сегодня — по часам машины, как у подписи времени.
const TODAY = `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

// Агент сегодня переименовал точку с вида, на котором она была «Хочу к врачу!»; позже её переименовал аналитик.
const COLLISION: Collision = {
  n: 10,
  by: 'агент',
  at: `${TODAY}T10:05:00Z`,
  state: 'столкновение',
  items: [
    {
      ref: 'xpm:point:zapis-k-vrachu/1',
      field: 'name',
      op: 'изменение',
      before: 'Хочу к врачу!',
      after: 'Б',
      current: 'В',
      change: { n: 9, by: 'Аналитик студии', at: '2026-11-29T09:40:00Z' },
    },
  ],
}

describe('столкновение правок', () => {
  it('плашка, «Было» строкой и две карточки — значение, кто и когда, своя кнопка у каждой', async () => {
    const { container } = render(
      <ChangeCollision collision={COLLISION} result={null} pending={null} onChoose={vi.fn()} />,
    )

    expect(screen.getByRole('region', { name: 'Две правки в одном месте' })).toBeInTheDocument()
    expect(screen.getByText('столкновение')).toBeInTheDocument()
    expect(screen.getByRole('term')).toHaveTextContent('Было')
    expect(screen.getByRole('term')).toHaveAttribute('data-tip', 'Значение до обеих правок')
    expect(screen.getByRole('definition')).toHaveTextContent('Хочу к врачу!')
    expect(screen.getByRole('status')).toHaveTextContent('Подтвердите одну правку: останется она')

    const current = within(screen.getByRole('group', { name: 'Действующая' }))
    expect(current.getByText('В')).toBeInTheDocument()
    expect(current.getByText('Аналитик студии, 29 ноября, 09:40')).toBeInTheDocument()
    expect(current.getByRole('button', { name: 'Подтвердить действующую' })).toBeEnabled()
    expect(screen.getByText('Действующая')).toHaveAttribute(
      'data-tip',
      'Правка, которая сейчас на карте',
    )

    const incoming = within(screen.getByRole('group', { name: 'Пришедшая' }))
    expect(incoming.getByText('Б')).toBeInTheDocument()
    expect(incoming.getByText('Агент, сегодня, 10:05')).toBeInTheDocument()
    expect(incoming.getByRole('button', { name: 'Подтвердить пришедшую' })).toBeEnabled()
    await expectNoA11yViolations(container)
  })

  it('кнопка отдаёт свой выбор: действующая — kept, пришедшая — taken', async () => {
    const user = userEvent.setup()
    const onChoose = vi.fn()
    render(
      <ChangeCollision collision={COLLISION} result={null} pending={null} onChoose={onChoose} />,
    )

    await user.click(screen.getByRole('button', { name: 'Подтвердить действующую' }))
    await user.click(screen.getByRole('button', { name: 'Подтвердить пришедшую' }))

    expect(onChoose.mock.calls).toEqual([['kept'], ['taken']])
  })

  it('пока выбор записывается, его кнопка ждёт, а вторую не нажать', () => {
    render(
      <ChangeCollision collision={COLLISION} result={null} pending="taken" onChoose={vi.fn()} />,
    )

    expect(screen.getByRole('button', { name: 'Подтвердить пришедшую' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Подтвердить действующую' })).toBeDisabled()
  })

  it('ответ дан — вместо пояснения его итог, кнопок выбора нет', () => {
    const { rerender } = render(
      <ChangeCollision collision={COLLISION} result="kept" pending={null} onChoose={vi.fn()} />,
    )

    expect(screen.getByRole('status')).toHaveTextContent('Оставлена действующая')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    rerender(
      <ChangeCollision collision={COLLISION} result="taken" pending={null} onChoose={vi.fn()} />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Оставлена пришедшая')
  })

  it('у действующей без правки на месте нет строки «кто и когда»', () => {
    const [item] = COLLISION.items
    render(
      <ChangeCollision
        collision={{ ...COLLISION, items: item ? [{ ...item, change: null }] : [] }}
        result={null}
        pending={null}
        onChoose={vi.fn()}
      />,
    )

    expect(
      within(screen.getByRole('group', { name: 'Действующая' })).queryByText(/, /),
    ).not.toBeInTheDocument()
  })
})

describe('значение места', () => {
  it('строка как есть, сущность — именем, список — через запятую, пустое — прочерк', () => {
    expect(placeValue('строим')).toBe('строим')
    expect(placeValue({ id: '1', name: 'Запись' })).toBe('Запись')
    expect(placeValue(['Почта', 'Звонок'])).toBe('Почта, Звонок')
    expect(placeValue(3)).toBe('3')
    expect(placeValue(undefined)).toBe('—')
    expect(placeValue('')).toBe('—')
    expect(placeValue([])).toBe('—')
    expect(placeValue({ lane: 'a' })).toBe('{"lane":"a"}')
  })

  it('кто и когда: агент — «Агент», человек — подписью; сегодня — словом', () => {
    expect(stampWords('агент', '2026-11-29T09:40:00Z', '2026-11-29')).toBe('Агент, сегодня, 09:40')
    expect(stampWords('Аналитик студии', '2026-11-28T18:05:00Z', '2026-11-29')).toBe(
      'Аналитик студии, 28 ноября, 18:05',
    )
  })
})
