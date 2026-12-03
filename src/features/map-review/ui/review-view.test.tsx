import { useQuery } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type MapFindings, mapFindingsQueryOptions } from '@/entities/finding'
import { projectQueryOptions } from '@/entities/project'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import {
  createTestQueryClient,
  expectNoA11yViolations,
  renderWithProviders,
  setupMockApi,
} from '@/shared/lib/testing'
import { useAnswer } from '../api/findings'
import { type FindingsSource, MapReviewView } from './review-view'

setupMockApi('populated')

interface Options {
  map?: string
  readOnly?: boolean
  // Свой источник находок вместо запроса: загрузка, сбой.
  findings?: FindingsSource
  // Свой ответ сервера находок.
  data?: MapFindings
}

function Harness({
  map,
  options,
  onOpenElement,
  onOpenChanges,
}: {
  map: string
  options: Options
  onOpenElement: (address: string) => void
  onOpenChanges: () => void
}) {
  const { data } = useQuery({ ...xpmMapQueryOptions('clinic', map), enabled: false })
  const query = useQuery(mapFindingsQueryOptions('clinic', map))
  const onAnswer = useAnswer('clinic', map)
  if (!data) return null
  const findings =
    options.findings ??
    (options.data ? { data: options.data, isError: false, refetch: () => undefined } : query)
  return (
    <MapReviewView
      data={data}
      findings={findings}
      onAnswer={onAnswer}
      readOnly={options.readOnly ?? false}
      onOpenElement={onOpenElement}
      onOpenChanges={onOpenChanges}
    />
  )
}

async function open(options: Options = {}) {
  const map = options.map ?? 'zapis-k-vrachu'
  const user = userEvent.setup()
  const queryClient = createTestQueryClient()
  await queryClient.fetchQuery(projectQueryOptions('clinic'))
  await queryClient.fetchQuery(xpmMapQueryOptions('clinic', map))
  const onOpenElement = vi.fn()
  const onOpenChanges = vi.fn()
  const view = renderWithProviders(
    <Harness
      map={map}
      options={options}
      onOpenElement={onOpenElement}
      onOpenChanges={onOpenChanges}
    />,
    { queryClient },
  )
  await waitFor(() => expect(view.container).not.toBeEmptyDOMElement())
  return { user, onOpenElement, onOpenChanges, ...view }
}

const section = (name: RegExp) => screen.getByRole('button', { name })
const row = (text: string) => screen.getByRole('button', { name: new RegExp(text) })

describe('MapReviewView', () => {
  it('три раздела с числами: правки агента, находки проверки, серые зоны и белые пятна', async () => {
    const { container } = await open()

    expect(await screen.findByText('Имя точки называет канал, а не шаг процесса')).toBeVisible()
    expect(section(/^Неразобранные правки: 2$/)).toHaveAttribute('aria-expanded', 'true')
    expect(section(/^Находки проверки: 4$/)).toBeVisible()
    expect(section(/^Серые зоны и белые пятна: 2$/)).toBeVisible()
    expect(row('Правка 1')).toHaveTextContent('Правка 1допущениеагент, 30 ноября, 18:40')
    expect(row('Серая зона, от «Сверка результатов»')).toHaveTextContent(
      'Серая зона, от «Сверка результатов» до «Разбор результатов»',
    )
    expect(row('Белое пятно')).toBeVisible()
    await expectNoA11yViolations(container)
  })

  it('находка в списке: элемент, текст, тяжесть словом, род и ответ', async () => {
    await open()

    const audit = await screen.findByRole('button', { name: /Дозвон в клинику/ })
    expect(audit).toHaveTextContent('ПредупреждениеСмысловой аудит')
    expect(row('Сверка результатов.*Ошибка')).toHaveTextContent('Проверка карты')
    expect(row('Пациент')).toHaveTextContent('К сведению')
    expect(row('Ответ на напоминание')).toHaveTextContent('Так задумано')
  })

  it('строка правки ведёт к «Правкам», зоны — к её разбору', async () => {
    const { user, onOpenChanges, onOpenElement } = await open()
    await screen.findByText('Имя точки называет канал, а не шаг процесса')

    await user.click(row('Правка 2'))
    expect(onOpenChanges).toHaveBeenCalledOnce()

    await user.click(row('Белое пятно'))
    expect(onOpenElement).toHaveBeenCalledWith('zone-z2')
  })

  it('разбор находки аудита: «←» к списку, элемент, тяжесть, чем грозит и как исправить, ответ', async () => {
    const { user, onOpenElement, container } = await open()

    await user.click(await screen.findByRole('button', { name: /Дозвон в клинику/ }))

    const back = screen.getByRole('button', { name: 'Назад: Что разобрать' })
    expect(back).toHaveTextContent('Что разобрать')
    expect(screen.getByText('Предупреждение')).toBeVisible()
    expect(screen.getByText('Смысловой аудит')).toBeVisible()
    expect(screen.getByText('Чем грозит')).toBeVisible()
    expect(screen.getByText('Как исправить')).toBeVisible()
    expect(screen.getByText('Основание')).toBeVisible()
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Открыть элемент: Дозвон в клинику' }))
    expect(onOpenElement).toHaveBeenCalledWith('point-3')

    await user.click(screen.getByRole('radio', { name: 'Нужна правка' }))
    await user.click(screen.getByRole('button', { name: 'Ответить' }))

    expect(await screen.findByRole('button', { name: 'Отменить' })).toBeVisible()
    expect(screen.getByRole('radio', { name: 'Нужна правка' })).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent(/^Я, сегодня, \d\d:\d\d$/)

    await user.click(back)
    expect(section(/^Находки проверки: 3$/)).toBeVisible()
    expect(row('Дозвон в клинику')).toHaveTextContent('Нужна правка')
  })

  it('ошибку проверки не закрыть ответом, правило с действием — делом; у ответа «Отменить»', async () => {
    const { user, onOpenElement } = await open()

    await user.click(await screen.findByRole('button', { name: /Сверка результатов.*Ошибка/ }))
    expect(screen.getByText('Ошибку ответом не закрыть, её исправляют')).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Ответ' })).not.toBeInTheDocument()
    expect(screen.queryByText('Чем грозит')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Назад: Что разобрать' }))

    await user.click(row('Пациент'))
    expect(screen.getByText('Ответ не нужен: сделайте это, и находка уйдёт')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Открыть элемент: Пациент' }))
    expect(onOpenElement).toHaveBeenCalledWith('lane-patient')
    await user.click(screen.getByRole('button', { name: 'Назад: Что разобрать' }))

    await user.click(row('Ответ на напоминание'))
    expect(screen.getByRole('radio', { name: 'Так задумано' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Отменить' }))
    expect(await screen.findByRole('button', { name: 'Ответить' })).toBeVisible()
    expect(screen.getByRole('radio', { name: 'Так задумано' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Так задумано' })).toBeEnabled()
    expect(screen.getByRole('textbox', { name: 'Почему' })).toHaveValue(
      'Напоминание — смс без ответа',
    )
  })

  it('карту только читают — разбор без ответа', async () => {
    const { user } = await open({ readOnly: true })

    await user.click(await screen.findByRole('button', { name: /Дозвон в клинику/ }))

    expect(screen.getByText('Чем грозит')).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Ответ' })).not.toBeInTheDocument()
  })

  it('находки грузятся — заготовка со словом; не открылись — сообщение и «Повторить», правки и зоны на месте', async () => {
    const refetch = vi.fn()
    const loading = await open({ findings: { data: undefined, isError: false, refetch } })
    expect(screen.getByRole('status')).toHaveTextContent('Проверка карты идёт')
    expect(section(/^Находки проверки: 0$/)).toBeVisible()
    loading.unmount()

    const { user } = await open({ findings: { data: undefined, isError: true, refetch } })
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Кабинет не открыл находки проверки. Остальное работает')
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    expect(refetch).toHaveBeenCalledOnce()
    expect(row('Правка 1')).toBeVisible()
  })

  it('находок нет — так и сказано, и что ещё не запускали', async () => {
    await open({ data: { open: 0, check: null, audits: [], findings: [] } })

    expect(screen.getByText('Находок нет')).toBeVisible()
    expect(screen.getByText('Проверка карты ещё не запускалась')).toBeVisible()
    expect(screen.getByText('Смысловой аудит ещё не запускали')).toBeVisible()
  })

  it('разбирать нечего — одна строка вместо разделов', async () => {
    await open({ map: 'dozvon-v-kliniku' })

    expect(
      await screen.findByText(
        'Разбирать нечего: правок агента без ответа, находок и серых зон нет',
      ),
    ).toBeVisible()
    expect(screen.getByText('Проверка карты ещё не запускалась')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Находки проверки/ })).not.toBeInTheDocument()
  })

  it('прогоны есть, находок нет; правок и зон нет — пустые разделы словами', async () => {
    const data: MapFindings = {
      open: 0,
      check: { checked_at: '2026-12-03T01:41:07Z', revision: 1 },
      audits: [{ audit: 'xpm-audit', lens: 'point-cut', at: '2026-12-03T01:40:00+03:00' }],
      findings: [],
    }
    await open({ map: 'dozvon-v-kliniku', data })

    expect(
      screen.getByText('Разбирать нечего: правок агента без ответа, находок и серых зон нет'),
    ).toBeVisible()
    expect(screen.queryByText(/ещё не запуска/)).not.toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})
