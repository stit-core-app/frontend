import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mapResponse, renderApp, setupSmallMap } from '@/app/testing'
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
setupSmallMap()

beforeAll(async () => {
  await import('@/pages/_cabinet.projects.$project.maps.$map.files.lazy')
})

const MAP = '/projects/clinic/maps/zapis-k-vrachu'
const FILES = '/api/projects/:id/maps/:map/files'

function open(path = `${MAP}/files`) {
  const view = renderApp(path)
  return { ...view, user: userEvent.setup() }
}

const tree = () => within(screen.getByRole('tree', { name: 'Файлы карты' }))
const preview = () => within(screen.getByRole('region', { name: 'Просмотр файла' }))
// Ожидания — явные: под нагрузкой лист и дерево открываются дольше секунды по умолчанию.
const WAIT = { timeout: 5_000 }
const findTree = () => screen.findByRole('tree', { name: 'Файлы карты' }, WAIT)
const details = () =>
  Object.fromEntries(
    preview()
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
  )

describe('«Файлы карты»', () => {
  it('дерево папки карты, сама карта открыта картинкой, сведения о файле', async () => {
    const { container } = open()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Файлы карты «Запись к врачу»' }),
    ).toBeInTheDocument()
    await findTree()
    expect(
      tree()
        .getAllByRole('treeitem')
        .map((row) => row.textContent),
    ).toEqual([
      'Карта',
      'map.yaml',
      'map.md',
      'map.changes.yaml',
      'Подготовка к встрече',
      'prep.yaml',
    ])
    expect(tree().getByRole('treeitem', { name: 'map.yaml' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(preview().getByRole('heading', { level: 2, name: 'map.yaml' })).toBeInTheDocument()
    expect(preview().getByRole('button', { name: 'Карта' })).toHaveAttribute('aria-pressed', 'true')
    expect(preview().getByText('Карта: дорожки, знаки, линии и описания')).toBeInTheDocument()
    expect(details()).toMatchObject({
      'Где лежит': 'docs/xpm/zapis-k-vrachu/map.yaml',
      'Кто записывает': 'Кабинет, после каждой правки',
    })
    expect(details().Записан).toMatch(/^\d+ ноября, \d\d:\d\d$|^1 декабря, \d\d:\d\d$/)
    expect(details().Размер).toMatch(/^\d+,\d КБ$/)
    expect(
      await preview().findByRole('region', { name: 'Карта «Запись к врачу»' }),
    ).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('«Файл» — карта как есть, строками; текст карты открыт словами, у него «Текст» и «Карта»', async () => {
    const { user } = open()
    await findTree()

    await user.click(preview().getByRole('button', { name: 'Файл' }))
    const yaml = await preview().findByRole('region', { name: 'map.yaml' })
    expect(within(yaml).getByText('xpm')).toHaveClass('bg-highlight')

    await user.click(tree().getByRole('treeitem', { name: 'map.md' }))
    expect(preview().getByRole('button', { name: 'Текст' })).toHaveAttribute('aria-pressed', 'true')
    expect(details()).toMatchObject({
      'Кто записывает': 'Кабинет, вместе с картой',
      Записан: 'Не сверяется',
    })
    expect(
      await preview().findByRole('heading', { level: 3, name: 'Запись к врачу' }),
    ).toBeInTheDocument()
    await user.click(preview().getByRole('button', { name: 'Карта' }))
    expect(
      await preview().findByRole('region', { name: 'Карта «Запись к врачу»' }),
    ).toBeInTheDocument()

    await user.click(tree().getByRole('treeitem', { name: 'prep.yaml' }))
    expect(preview().queryByRole('group', { name: 'Как показать файл' })).not.toBeInTheDocument()
    expect(details()['Кто записывает']).toBe('Агент, вы можете изменить')
    expect(await preview().findByText(/Сколько звонков теряется до ответа\?/)).toBeInTheDocument()
  })

  it('папка без выбранного файла: её путь и что делать; пустая папка говорит, чего в ней нет', async () => {
    const { user } = open('/projects/clinic/maps/zabor-biomateriala/files')
    await findTree()

    await user.click(tree().getByRole('treeitem', { name: 'Подготовка к встрече' }))
    expect(
      preview().getByRole('heading', { level: 2, name: 'Подготовка к встрече' }),
    ).toBeInTheDocument()
    expect(details()['Где лежит']).toBe('.claude/skills/entrypoint/state/xpm/zabor-biomateriala/')
    expect(
      preview().getByText(/^Здесь появятся подготовки к встречам по этой карте/),
    ).toBeInTheDocument()

    await user.click(tree().getByRole('treeitem', { name: 'Карта' }))
    expect(preview().getByText('Нажмите на файл, и он откроется здесь')).toBeInTheDocument()
  })

  it('полный путь — в буфер обмена, «Скопировано» около двух секунд; браузер не дал — путь для выделения', async () => {
    // Корень — у проекта заказчика: «Сеть клиник» по описи встроенная, здесь она — проект заказчика.
    db.project.update({ where: { org: { equals: 'clinic' } }, data: { origin: 'connected' } })
    const { user } = open()
    await findTree()

    await user.click(preview().getByRole('button', { name: 'Скопировать полный путь' }))
    expect(await navigator.clipboard.readText()).toBe(
      '/home/user/strategy/docs/xpm/zapis-k-vrachu/map.yaml',
    )
    expect(preview().getByText('Скопировано')).toBeInTheDocument()
    await waitFor(() => expect(preview().queryByText('Скопировано')).not.toBeInTheDocument(), {
      timeout: 3000,
    })

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'))
    await user.click(preview().getByRole('button', { name: 'Скопировать полный путь' }))
    const alert = await preview().findByRole('alert')
    expect(alert).toHaveTextContent(
      'Браузер не дал скопировать. Выделите полный путь и скопируйте сами',
    )
    expect(alert).toHaveTextContent('/home/user/strategy/docs/xpm/zapis-k-vrachu/map.yaml')
  }, 10_000)

  it('у встроенного проекта корня нет — копируется путь от корня стратегии', async () => {
    const builtin = db.project.findFirst({ where: { origin: { equals: 'builtin' } } })
    const map = db.map.findFirst({ where: { projectId: { equals: builtin?.id ?? '' } } })
    server.use(
      http.get(`/api/projects/${builtin?.id}/maps/${map?.map}`, () =>
        HttpResponse.json(
          mapResponse({
            xpm: 4,
            map: { name: 'Как работать', modality: 'как есть', status: 'stable' },
            lanes: [{ id: 'a', name: 'Аналитик', kind: 'актор' }],
            nodes: [],
          }),
        ),
      ),
    )
    const { user } = open(`/projects/${builtin?.org}/maps/${map?.map}/files`)
    await findTree()

    await user.click(preview().getByRole('button', { name: 'Скопировать полный путь' }))
    expect(await navigator.clipboard.readText()).toBe(`docs/xpm/${map?.map}/map.yaml`)
  })

  it('файлы изменили в обход кабинета — сообщение и «Открыть версию»', async () => {
    setScenario('stale')
    open()
    await findTree()

    expect(
      screen.getByText(
        'Файлы в стратегии изменили в обход кабинета. Перенести изменения или перезаписать файлы можно на листе версии',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Открыть версию' })).toHaveAttribute(
      'href',
      `${MAP}/version`,
    )
  })

  it.each([
    [
      'closed',
      'Файлы проекта закрыты для записи: правки сохранятся в кабинете и попадут в файлы, когда вы разрешите ему запись',
    ],
    [
      'unavailable',
      'Файлов проекта нет на этом устройстве. Верните их на место или подключите проект заново',
    ],
  ])(
    'запись файлов на устройстве %s — строка над файлами, дерево на месте',
    async (filesWrite, text) => {
      db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { filesWrite } })
      const { container } = open()
      await findTree()

      expect(screen.getByText(text)).toBeInTheDocument()
      expect(screen.getAllByRole('status').map((status) => status.textContent)).toContainEqual(
        expect.stringContaining(text),
      )
      await expectNoA11yViolations(container)
    },
  )

  it('запись файлов открыта — строки о папке нет', async () => {
    open()
    await findTree()

    expect(screen.queryByText(/^Файлы проекта закрыты|^Файлов проекта нет/)).toBeNull()
  })

  it('дерево открылось, а файл — нет: причина и «Повторить», дерево и сведения на месте', async () => {
    let fail = true
    server.use(
      http.get(`${FILES}/map.yaml`, () =>
        fail
          ? HttpResponse.json(
              {
                status: 503,
                title: 'x',
                code: 'EXCHANGE_STRATEGY_UNAVAILABLE',
                detail: 'Папка стратегии сейчас недоступна.',
              },
              { status: 503 },
            )
          : undefined,
      ),
    )
    const { user } = open()
    await findTree()

    await user.click(preview().getByRole('button', { name: 'Файл' }))
    const alert = await preview().findByRole('alert')
    expect(alert).toHaveTextContent(
      'Кабинет не открыл файл: папка стратегии сейчас недоступна. Сам файл на месте',
    )
    expect(details()['Где лежит']).toBe('docs/xpm/zapis-k-vrachu/map.yaml')

    fail = false
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    expect(await preview().findByRole('region', { name: 'map.yaml' })).toBeInTheDocument()
  })

  it('файл, который кабинет не показывает: сообщение сразу, файл не запрашивается, «Повторить» нет', async () => {
    setScenario('partial-failure')
    const asked: string[] = []
    server.events.on('request:start', ({ request }) => {
      asked.push(new URL(request.url).pathname)
    })
    const { user } = open()
    await findTree()

    await user.click(tree().getByRole('treeitem', { name: 'map.md' }))
    expect(
      preview().getByText(
        'Этот файл кабинет не показывает: он не текстовый, слишком большой или закрыт для чтения. Сам файл на месте',
      ),
    ).toBeInTheDocument()
    expect(preview().queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
    expect(details()).toMatchObject({ Записан: 'Кабинет не показывает', Размер: '—' })
    server.events.removeAllListeners('request:start')
    expect(asked.filter((path) => path.endsWith('/files/map.md'))).toEqual([])
  })

  it('файл стал нечитаемым после дерева — на 422 та же строка, без «Повторить»', async () => {
    server.use(
      http.get(`${FILES}/map.yaml`, () =>
        HttpResponse.json(
          { status: 422, title: 'x', code: 'EXCHANGE_UNREADABLE_FILE', detail: 'Файл не в UTF-8.' },
          { status: 422 },
        ),
      ),
    )
    const { user } = open()
    await findTree()

    await user.click(preview().getByRole('button', { name: 'Файл' }))
    expect(await preview().findByText(/^Этот файл кабинет не показывает/)).toBeInTheDocument()
    expect(preview().queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
  })

  it('карта картинкой не открылась — причина и «Повторить»; пока открывается — слово статуса', async () => {
    let fail = true
    // Ответ карты держится, пока тест не увидел «Файл открывается»: карта и дерево файлов грузятся вместе, и под
    // нагрузкой задержка ответа кончалась раньше, чем появлялось дерево.
    const answer = { now: (): void => undefined }
    const held = new Promise<void>((resolve) => {
      answer.now = resolve
    })
    server.use(
      http.get('/api/projects/:id/maps/zapis-k-vrachu', async () => {
        if (!fail) return undefined
        await held
        return HttpResponse.json({ status: 500, title: 'x', code: 'INTERNAL' }, { status: 500 })
      }),
    )
    const { user } = open()
    await findTree()

    expect(preview().getByText('Файл открывается')).toBeInTheDocument()
    answer.now()
    const alert = await preview().findByRole('alert', {}, WAIT)
    expect(alert).toHaveTextContent(
      'Кабинет не открыл файл: сервис ответил ошибкой. Сам файл на месте',
    )
    fail = false
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    expect(
      await preview().findByRole('region', { name: 'Карта «Запись к врачу»' }, WAIT),
    ).toBeInTheDocument()
  })

  it('лист не открылся — причина у места и «Повторить»; пока открывается — заготовка', async () => {
    let fail = true
    // Отказ держится, пока тест не увидел заготовку: отпускает его сам тест, а не таймер.
    const answer = Promise.withResolvers<void>()
    server.use(
      http.get(FILES, async () => {
        if (!fail) return undefined
        await answer.promise
        return HttpResponse.json(
          {
            status: 503,
            title: 'x',
            code: 'EXCHANGE_STRATEGY_UNAVAILABLE',
            detail: 'Стратегия недоступна.',
          },
          { status: 503 },
        )
      }),
    )
    const { user } = open()

    expect(await screen.findByText('Файлы открываются', {}, WAIT)).toBeInTheDocument()
    answer.resolve()
    const alert = await screen.findByRole('alert', {}, WAIT)
    expect(alert).toHaveTextContent(
      'Кабинет не открыл файлы карты: стратегия недоступна. Карта на месте',
    )
    fail = false
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    await findTree()
  })

  it('ответ не по контракту — сообщение со словами кабинета', async () => {
    server.use(http.get(FILES, () => HttpResponse.json({ data: { map: 'zapis-k-vrachu' } })))
    open()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Кабинет не открыл файлы карты: сервис ответил ошибкой. Карта на месте',
    )
  })

  it('пока лист обновляется — слово статуса у заголовка, дерево на месте', async () => {
    const { queryClient } = open()
    await findTree()
    // Ответ держится, пока тест не увидел слово статуса.
    const answer = Promise.withResolvers<void>()
    server.use(http.get(FILES, () => answer.promise.then(() => undefined), { once: true }))

    act(() => {
      void queryClient.invalidateQueries({ queryKey: ['map-files'] })
    })
    expect(await screen.findByText('Лист обновляется', {}, WAIT)).toBeInTheDocument()
    expect(tree().getByRole('treeitem', { name: 'map.yaml' })).toBeInTheDocument()
    answer.resolve()
    await waitFor(
      () => expect(screen.queryByText('Лист обновляется')).not.toBeInTheDocument(),
      WAIT,
    )
  })

  it('карты на сервере нет — «Карта не найдена» и выход к картам проекта', async () => {
    server.use(
      http.get(FILES, () =>
        HttpResponse.json(
          { status: 404, title: 'Not Found', code: 'EXCHANGE_MAP_NOT_FOUND' },
          { status: 404 },
        ),
      ),
    )
    open()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карта не найдена' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Возможно, в адресе опечатка или карты нет в этом проекте'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'К картам проекта' })).toHaveAttribute(
      'href',
      '/projects/clinic',
    )
  })

  it.each([
    ['лист', FILES],
    ['карта картинкой', '/api/projects/:id/maps/zapis-k-vrachu'],
    ['файл', `${FILES}/map.md`],
  ])('сеанс кончился (%s) — экран сеанса кабинета', async (_, path) => {
    server.use(
      http.get(path, () =>
        HttpResponse.json({ status: 401, title: 'x', code: 'UNAUTHORIZED' }, { status: 401 }),
      ),
      http.post('/api/auth/refresh', () => new HttpResponse(null, { status: 401 })),
    )
    const { user } = open()
    if (path.endsWith('map.md')) {
      await findTree()
      await user.click(tree().getByRole('treeitem', { name: 'map.md' }))
    }

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Сеанс закончился' }),
    ).toBeInTheDocument()
  })

  it('папки карты нет — просмотр просит выбрать файл; пустая папка без пути — что в ней будет', async () => {
    server.use(
      http.get(FILES, () =>
        HttpResponse.json({
          data: {
            map: 'zapis-k-vrachu',
            name: 'Запись к врачу',
            sync: 'missing',
            groups: [{ id: 'prep', files: null }],
          },
        }),
      ),
    )
    const { user } = open()

    expect(await screen.findByText('Нажмите на файл, и он откроется здесь')).toBeInTheDocument()
    expect(screen.getByText(/^Файлы в стратегии изменили в обход кабинета/)).toBeInTheDocument()
    await user.click(tree().getByRole('treeitem', { name: 'Подготовка к встрече' }))
    expect(preview().getByText(/^Здесь появятся подготовки/)).toBeInTheDocument()
    expect(preview().queryByRole('term')).not.toBeInTheDocument()
  })

  it('файл не сверить: вместо времени записи — состояние словами, размера нет — прочерк', async () => {
    server.use(
      http.get(FILES, () =>
        HttpResponse.json({
          data: {
            map: 'zapis-k-vrachu',
            name: 'Запись к врачу',
            sync: 'ok',
            groups: [
              {
                id: 'map',
                files: [
                  {
                    name: 'map.yaml',
                    path: 'docs/xpm/zapis-k-vrachu/map.yaml',
                    role: 'map',
                    writer: 'app',
                    exists: true,
                    size: null,
                    modified_at: null,
                    state: 'unchecked',
                  },
                ],
              },
            ],
          },
        }),
      ),
    )
    open()
    await findTree()

    expect(details()).toEqual({
      'Где лежит': 'docs/xpm/zapis-k-vrachu/map.yaml',
      Записан: 'Не сверяется',
      'Кто записывает': 'Кабинет, после каждой правки',
      Размер: '—',
    })
  })
})
