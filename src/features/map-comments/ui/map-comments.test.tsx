import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { commentTime, type MapComments, type Thread } from '@/entities/comment'
import { XpmMapSchema } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { useCommentsUi } from '../model/store'
import { MapCommentsView } from './map-comments'

const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  nodes: [
    { id: '2', type: 'point', lane: 'p', name: 'Выбор врача' },
    { id: '1', type: 'point', lane: 'p', name: 'Хочу к врачу' },
  ],
})

const AT = '2026-12-02T09:40:00+03:00'
const thread = (id: number, ref: string, state: Thread['state'], replies = 0): Thread => {
  const posts: Thread['posts'] = [
    { by: 'агент', at: AT, text: `Вопрос ${id}` },
    ...Array.from({ length: replies }, () => ({ by: 'Я', at: AT, text: 'Ответ' })),
  ]
  const base = { id, ref, posts, replies, element_removed: false }
  return state === 'открыт' ? { ...base, state } : { ...base, state, resolved: { by: 'Я', at: AT } }
}

const list = (threads: Thread[]): MapComments => ({
  map: 'm',
  counts: { open: 0, resolved: 0 },
  threads,
})

function show(comments: MapComments | undefined) {
  const onOpen = vi.fn()
  const view = render(
    <MapCommentsView project="clinic" map="m" content={MAP} comments={comments} onOpen={onOpen} />,
  )
  return { onOpen, ...view }
}

describe('вид «Комментарии карты»', () => {
  it('ветки по ходу карты: открытые разделом, решённые — свёрнутым разделом', async () => {
    const { container } = show(
      list([
        thread(5, 'xpm:lane:m/p', 'открыт'),
        thread(3, 'xpm:point:m/1', 'открыт', 2),
        thread(4, 'xpm:point:m/2', 'открыт', 1),
        thread(1, 'xpm:point:m/2', 'решён'),
        thread(6, 'xpm:map:m', 'открыт'),
      ]),
    )

    const open = screen.getByRole('button', { name: 'Открытые: 4' })
    expect(open).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Решённые: 1' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    const rows = screen.getAllByText(/^Вопрос \d$/).map((row) => row.textContent)
    expect(rows.slice(0, 4)).toEqual(['Вопрос 4', 'Вопрос 3', 'Вопрос 5', 'Вопрос 6'])
    expect(screen.getByText(`агент, ${commentTime(AT)}, 2 ответа`)).toBeVisible()
    expect(screen.getByText(`агент, ${commentTime(AT)}, 1 ответ`)).toBeVisible()
    await expectNoA11yViolations(container)
  })

  it('строка ведёт в панель элемента и отмечает ветку; у карты целиком строка не нажимается', async () => {
    const user = userEvent.setup()
    const { onOpen } = show(
      list([thread(4, 'xpm:point:m/2', 'открыт'), thread(6, 'xpm:map:m', 'открыт')]),
    )

    await user.click(screen.getByRole('button', { name: /Выбор врача/ }))

    expect(onOpen).toHaveBeenCalledWith('point-2')
    expect(useCommentsUi.getState().target).toEqual({
      where: 'clinic/m',
      home: 'xpm:point:m/2',
      id: 4,
    })
    expect(screen.getByText('Вопрос 6')).toBeVisible()
    expect(screen.getByText('Запись к врачу')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Вопрос 6/ })).toBeNull()
  })

  it('веток нет — подсказка, где их оставляют; открытых нет — «все решены»; пока грузятся — пусто', () => {
    const { rerender, container } = show(list([]))
    expect(
      screen.getByText(
        'Комментариев нет. Вопрос или сомнение оставляют у элемента: выберите знак и откройте «Комментарии»',
      ),
    ).toBeVisible()

    rerender(
      <MapCommentsView
        project="clinic"
        map="m"
        content={MAP}
        comments={list([thread(1, 'xpm:point:m/5.1', 'решён')])}
        onOpen={vi.fn()}
      />,
    )
    expect(screen.getByText('Открытых нет: все решены')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Открытые: 0' })).toBeVisible()

    rerender(
      <MapCommentsView
        project="clinic"
        map="m"
        content={MAP}
        comments={undefined}
        onOpen={vi.fn()}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
