import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { z } from 'zod'
import { renderApp } from '@/app/testing'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')

beforeAll(async () => {
  await import('@/pages/_cabinet.projects.$project.maps.$map.version.lazy')
})

const MAP = '/projects/clinic/maps/zapis-k-vrachu'
const API = '/api/projects/:id/maps/zapis-k-vrachu'
const DIFF = 'Что изменилось в файлах'
const PULL = 'Перенести из файлов'
const OVERWRITE = 'Перезаписать файлы'

function open() {
  const view = renderApp(`${MAP}/version`)
  return { ...view, user: userEvent.setup() }
}

const findTitle = () =>
  screen.findByRole('heading', { level: 1, name: 'Версия карты «Запись к врачу»' })
const findDiff = () => screen.findByRole('region', { name: DIFF })
const pairs = (region: HTMLElement) =>
  within(region)
    .getAllByRole('term')
    .map((term) => [term.textContent, term.nextElementSibling?.textContent])

const Mode = z.object({ mode: z.string() })
// Ответ сервера только на подтверждение: показ идёт к моку.
const onConfirm = (path: string, answer: () => Response | undefined) =>
  http.post(path, async ({ request }) =>
    Mode.parse(await request.clone().json()).mode === 'confirm' ? answer() : undefined,
  )
const failure = (status: number, code: string, detail?: string) =>
  HttpResponse.json({ status, title: 'x', code, ...(detail && { detail }) }, { status })

describe('«Версия карты»', () => {
  it('версий ещё нет: заголовок и подпись, «К карте»; без правок и расхождения других разделов нет', async () => {
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { pending: 0 } })
    const { container } = open()

    expect(await findTitle()).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Версия карты' })).toHaveTextContent(
      'Версию этой карты ещё не фиксировали',
    )
    expect(screen.getByRole('link', { name: 'К карте' })).toHaveAttribute('href', MAP)
    expect(screen.queryByRole('region', { name: /Правки вне версии/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: DIFF })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('правки вне версии — списком: где словами, кто и когда; число — в заголовке', async () => {
    server.use(
      http.get(`${API}/changes`, () =>
        HttpResponse.json({
          data: {
            map: 'zapis-k-vrachu',
            version: 9,
            counts: {
              pending: 0,
              assumed: 1,
              collisions: 0,
              confirmed: 0,
              rejected: 0,
              matched: 120,
            },
            changes: [
              {
                n: 8,
                at: '2026-12-03T12:30:00Z',
                by: 'Аналитик проекта',
                action: 'edit',
                state: null,
                items: [
                  { ref: 'xpm:event:zapis-k-vrachu/С1', field: 'name', op: 'изменение' },
                  { ref: 'xpm:event:zapis-k-vrachu/С1', field: 'note', op: 'добавление' },
                  { ref: 'xpm:lane:zapis-k-vrachu/patient', op: 'изменение' },
                ],
                decides: null,
              },
              {
                n: 9,
                at: 'вчера',
                by: 'агент',
                action: 'add',
                state: 'допущение',
                items: null,
                decides: null,
              },
            ],
          },
        }),
      ),
    )
    open()

    const changes = await screen.findByRole('region', { name: 'Правки вне версии: 120' })
    const rows = within(changes).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent(
      /^Появились симптомы, ПациентАналитик проекта · 3 декабря в \d\d:30$/,
    )
    expect(rows[1]).toHaveTextContent(/^агент · вчера$/)
  })

  it('правки агента без ответа — тоже вне версии: в списке с подписью агента', async () => {
    open()

    const changes = await screen.findByRole('region', { name: 'Правки вне версии: 2' })
    const rows = within(changes).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(/агент · 30 ноября в 18:40$/)
  })

  it('файлы изменили в обход кабинета: разница — где, в кабинете и в стратегии; выбор и подсказка', async () => {
    setScenario('stale')
    const { container } = open()

    const diff = await findDiff()
    expect(await within(diff).findByText('Появились симптомы · name')).toBeInTheDocument()
    expect(pairs(diff)).toEqual([
      ['В кабинете', 'Появились симптомы'],
      ['В стратегии', 'Появились симптомы — по файлам'],
    ])
    expect(within(diff).getByRole('status')).toHaveTextContent(
      'Файлы в стратегии изменили в обход кабинета',
    )
    expect(
      within(diff).getByText('Выбор за вами: без него кабинет ничего не перезапишет'),
    ).toBeInTheDocument()
    expect(within(diff).getByRole('button', { name: PULL })).toBeInTheDocument()
    expect(within(diff).getByRole('button', { name: OVERWRITE })).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('перенос из файлов — окно; «Отмена» ничего не трогает, подтверждение переносит, разницы нет', async () => {
    setScenario('stale')
    const { user } = open()
    const diff = await findDiff()

    await user.click(await within(diff).findByRole('button', { name: PULL }))
    let dialog = await screen.findByRole('dialog', { name: 'Перенести изменения из файлов?' })
    expect(dialog).toHaveTextContent(
      'Изменения из файлов встанут в кабинет одной правкой, их допущения останутся допущениями',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(diff).getByText('Появились симптомы · name')).toBeInTheDocument()

    await user.click(within(diff).getByRole('button', { name: PULL }))
    dialog = await screen.findByRole('dialog', { name: 'Перенести изменения из файлов?' })
    await user.click(within(dialog).getByRole('button', { name: PULL }))

    expect(await screen.findByText('Перенесено из файлов')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: DIFF })).not.toBeInTheDocument(),
    )
  })

  it('перезапись — окно: что уйдёт и как вернуть; «Отмена» закрывает, подтверждение пишет файлы', async () => {
    setScenario('stale')
    const { user } = open()
    const diff = await findDiff()

    await user.click(await within(diff).findByRole('button', { name: OVERWRITE }))
    let dialog = await screen.findByRole('dialog', { name: 'Перезаписать файлы карты?' })
    expect(dialog).toHaveTextContent(
      'Изменения в файлах уйдут, на их место встанет то, что записал кабинет',
    )
    expect(dialog).toHaveTextContent('Вернуть их можно только из истории стратегии')
    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(within(diff).getByRole('button', { name: OVERWRITE }))
    dialog = await screen.findByRole('dialog', { name: 'Перезаписать файлы карты?' })
    await user.click(within(dialog).getByRole('button', { name: OVERWRITE }))

    expect(await screen.findByText('Файлы перезаписаны')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: DIFF })).not.toBeInTheDocument(),
    )
  })

  it('файлы изменились после показа перезаписи — показ заново, окно открыто; второе «да» пишет', async () => {
    setScenario('stale')
    let stale = true
    let previews = 0
    server.use(
      http.post(`${API}/overwrite`, async ({ request }) => {
        if (Mode.parse(await request.clone().json()).mode === 'preview') {
          previews += 1
          return undefined
        }
        if (!stale) return undefined
        stale = false
        return failure(409, 'EXCHANGE_OVERWRITE_PREVIEW_STALE')
      }),
    )
    const { user } = open()
    const diff = await findDiff()

    await user.click(await within(diff).findByRole('button', { name: OVERWRITE }))
    const dialog = await screen.findByRole('dialog', { name: 'Перезаписать файлы карты?' })
    await user.click(within(dialog).getByRole('button', { name: OVERWRITE }))
    await waitFor(() => expect(previews).toBe(2))
    expect(screen.getByRole('dialog', { name: 'Перезаписать файлы карты?' })).toBeInTheDocument()
    expect(within(diff).getByText('Появились симптомы · name')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: OVERWRITE }))
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: DIFF })).not.toBeInTheDocument(),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('перенос не прошёл — сообщение и «Повторить» снова спрашивает', async () => {
    setScenario('stale')
    server.use(onConfirm(`${API}/load`, () => failure(503, 'EXCHANGE_STRATEGY_UNAVAILABLE')))
    const { user } = open()
    const diff = await findDiff()

    await user.click(await within(diff).findByRole('button', { name: PULL }))
    const dialog = await screen.findByRole('dialog', { name: 'Перенести изменения из файлов?' })
    await user.click(within(dialog).getByRole('button', { name: PULL }))

    const alert = await within(diff).findByRole('alert')
    expect(alert).toHaveTextContent(
      'Кабинет не перенёс изменения: файлы и данные кабинета прежние, повторите',
    )
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    expect(
      await screen.findByRole('dialog', { name: 'Перенести изменения из файлов?' }),
    ).toBeInTheDocument()
  })

  it('перезапись не показалась — причина словами сервера, окна нет', async () => {
    setScenario('stale')
    server.use(
      http.post(`${API}/overwrite`, () =>
        failure(503, 'EXCHANGE_STRATEGY_UNAVAILABLE', 'Стратегия недоступна.'),
      ),
    )
    const { user } = open()
    const diff = await findDiff()

    await user.click(await within(diff).findByRole('button', { name: OVERWRITE }))
    expect(await within(diff).findByRole('alert')).toHaveTextContent('Стратегия недоступна.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('перезапись не прошла — окно закрыто, причина без слов сервера — «сервис ответил ошибкой»', async () => {
    setScenario('stale')
    server.use(onConfirm(`${API}/overwrite`, () => failure(500, 'INTERNAL')))
    const { user } = open()
    const diff = await findDiff()

    await user.click(await within(diff).findByRole('button', { name: OVERWRITE }))
    const dialog = await screen.findByRole('dialog', { name: 'Перезаписать файлы карты?' })
    await user.click(within(dialog).getByRole('button', { name: OVERWRITE }))

    expect(await within(diff).findByRole('alert')).toHaveTextContent('сервис ответил ошибкой')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('карта только для чтения — разница видна, выбора нет', async () => {
    setScenario('stale')
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { readOnly: true } })
    open()
    const diff = await findDiff()

    expect(await within(diff).findByText('Появились симптомы · name')).toBeInTheDocument()
    expect(within(diff).queryByRole('button')).not.toBeInTheDocument()
    expect(within(diff).queryByText(/Выбор за вами/)).not.toBeInTheDocument()
  })

  it('файлы перенести нельзя, только перезаписать — одна кнопка', async () => {
    setScenario('stale')
    server.use(
      http.post(`${API}/load`, () =>
        HttpResponse.json({ data: { case: 'overwrite', files: [], transfer: [], losses: null } }),
      ),
    )
    open()
    const diff = await findDiff()

    expect(await within(diff).findByRole('button', { name: OVERWRITE })).toBeInTheDocument()
    expect(within(diff).queryByRole('button', { name: PULL })).not.toBeInTheDocument()
  })

  it('показ разницы не открылся — причина вместо разницы, выбора нет; пока открывается — заготовка', async () => {
    setScenario('stale')
    server.use(
      http.post(`${API}/load`, async () => {
        await delay(50)
        return failure(503, 'EXCHANGE_STRATEGY_UNAVAILABLE', 'Стратегия недоступна.')
      }),
    )
    open()
    const diff = await findDiff()

    expect(within(diff).getByText('Лист обновляется')).toBeInTheDocument()
    expect(await within(diff).findByRole('alert')).toHaveTextContent('Стратегия недоступна.')
    expect(within(diff).queryByRole('button')).not.toBeInTheDocument()
  })

  it('лист не открылся — причина и «Повторить»; пока открывается — заготовка', async () => {
    let fail = true
    server.use(
      http.get(`${API}/changes`, async () => {
        await delay(50)
        return fail
          ? failure(503, 'EXCHANGE_STRATEGY_UNAVAILABLE', 'Стратегия недоступна. Повторите позже.')
          : undefined
      }),
    )
    const { user } = open()

    expect(await screen.findByText('Версия открывается')).toBeInTheDocument()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Кабинет не открыл версию карты: стратегия недоступна. Карта на месте',
    )
    fail = false
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('region', { name: 'Версия карты' })).toBeInTheDocument()
  })

  it.each([
    ['ответ не по контракту', () => HttpResponse.json({ data: { map: 'x' } })],
    ['отказ без слов', () => failure(500, 'INTERNAL')],
  ])('%s — сообщение со словами кабинета', async (_, answer) => {
    server.use(http.get(`${API}/files`, answer))
    open()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Кабинет не открыл версию карты: сервис ответил ошибкой. Карта на месте',
    )
  })

  it('пока лист обновляется — слово статуса у заголовка', async () => {
    const { queryClient } = open()
    await screen.findByRole('region', { name: 'Версия карты' })
    server.use(
      http.get(`${API}/changes`, async () => {
        await delay(100)
        return undefined
      }),
    )

    act(() => {
      void queryClient.invalidateQueries({ queryKey: ['xpm-map'] })
    })
    expect(await screen.findByText('Лист обновляется')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Лист обновляется')).not.toBeInTheDocument())
  })

  it('карты на сервере нет — «Карта не найдена» и выход к картам проекта', async () => {
    server.use(http.get(API, () => failure(404, 'EXCHANGE_MAP_NOT_FOUND')))
    open()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карта не найдена' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'К картам проекта' })).toHaveAttribute(
      'href',
      '/projects/clinic',
    )
  })

  it.each([
    ['карта', API],
    ['файлы', `${API}/files`],
    ['правки', `${API}/changes`],
  ])('сеанс кончился (%s) — экран сеанса кабинета', async (_, path) => {
    server.use(
      http.get(path, () => failure(401, 'UNAUTHORIZED')),
      http.post('/api/auth/refresh', () => new HttpResponse(null, { status: 401 })),
    )
    open()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Сеанс закончился' }),
    ).toBeInTheDocument()
  })
})

const CHECKS = 'Проверка карты'
const finding = (code: string, severity: string, state = 'открыта') => ({
  kind: 'check',
  code,
  ref: 'xpm:point:zapis-k-vrachu/14',
  audit: 'xpm.py',
  lens: 'check',
  severity,
  title: `${code}: находка проверки`,
  at: '2026-12-03T01:41:07Z',
  state,
  closing: 'fix',
})
const serveFindings = (data: object) =>
  server.use(http.get(`${API}/findings`, () => HttpResponse.json({ data })))

describe('«Версия карты»: проверка карты', () => {
  it('ошибка проверки — находкой с тяжестью и местом; «Ошибок нет» нет, находок аудита в разделе нет', async () => {
    open()
    const checks = await screen.findByRole('region', { name: CHECKS })

    await waitFor(() => expect(checks).toHaveTextContent('XPM-E07 точка 14'))
    expect(checks).toHaveTextContent('Ошибка')
    expect(checks).toHaveTextContent('Сверка результатов')
    expect(checks).toHaveTextContent('XPM-W12 точка 8')
    expect(checks).not.toHaveTextContent('Ошибок нет')
    expect(checks).not.toHaveTextContent('Имя точки называет канал')
  })

  it('ошибок нет — так и сказано; предупреждения ниже, отвеченная находка не ждёт', async () => {
    serveFindings({
      open: 1,
      check: { checked_at: '2026-12-03T01:41:07Z', revision: 3 },
      audits: [],
      findings: [finding('XPM-W12', 'предупреждение'), finding('XPM-E07', 'ошибка', 'принята')],
    })
    open()
    const checks = await screen.findByRole('region', { name: CHECKS })

    await waitFor(() => expect(checks).toHaveTextContent('Ошибок нет'))
    expect(checks).toHaveTextContent('XPM-W12: находка проверки')
    expect(checks).not.toHaveTextContent('XPM-E07')
  })

  it('проверку не запускали — так и сказано, «Ошибок нет» нет', async () => {
    serveFindings({ open: 0, audits: [], findings: [] })
    open()
    const checks = await screen.findByRole('region', { name: CHECKS })

    await waitFor(() => expect(checks).toHaveTextContent('Проверка карты ещё не запускалась'))
    expect(checks).not.toHaveTextContent('Ошибок нет')
  })
})
