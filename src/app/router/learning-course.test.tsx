import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import { useLessonProgress } from '@/entities/xpm-hint'
import { setupMockApi } from '@/shared/lib/testing'

// Оглавление на нескольких статьях с текстом: статьи без текста и разделы без них не показываются.
const GUIDE = vi.hoisted(() => ({
  sections: [
    {
      id: 'start',
      articles: [
        {
          id: 'one',
          title: 'Первая статья',
          minutes: 1,
          body: [
            { kind: 'item', id: 'a', lead: 'Раз', text: [' — первый пункт.'] },
            { kind: 'item', id: 'b', lead: 'Два', text: [' — второй пункт.'] },
          ],
        },
        {
          id: 'two',
          title: 'Вторая статья',
          minutes: 2,
          body: [{ kind: 'paragraph', id: 'p', text: ['Текст второй статьи.'] }],
        },
        { id: 'blank', title: 'Статья без текста' },
      ],
    },
    {
      id: 'method',
      articles: [
        {
          id: 'three',
          title: 'Третья статья',
          minutes: 3,
          body: [{ kind: 'paragraph', id: 'q', text: ['Текст третьей статьи.'] }],
        },
        {
          id: 'four',
          title: 'Четвёртая статья',
          minutes: 1,
          body: [{ kind: 'paragraph', id: 'r', text: ['Текст четвёртой статьи.'] }],
        },
      ],
    },
    { id: 'agent', articles: [{ id: 'later', title: 'Статья агента без текста' }] },
  ],
}))

vi.mock('@/entities/xpm-hint/model/guide.json', () => ({ default: GUIDE }))

setupMockApi('populated')

// База знаний — ленивый модуль: без прогрева первый тест файла платит за его загрузку и под нагрузкой не укладывается
// в секунду ожидания findByRole.
beforeAll(async () => {
  await Promise.all([import('@/pages/_cabinet.learning.lazy'), import('@/entities/xpm-hint')])
})

beforeEach(() => {
  useLessonProgress.setState({ done: [], places: {} })
})

const toc = () => screen.getByRole('navigation', { name: 'База знаний' })
const opened = (name: string) => screen.findByRole('region', { name })

describe('оглавление Базы знаний', () => {
  it('разделы и статьи с текстом; минуты «Начать» — сумма времени чтения его статей', async () => {
    renderApp('/learning')
    await opened('Первая статья')

    expect(
      within(toc())
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual(['Начать за 3 минуты', 'Метод'])
    expect(within(toc()).getByText('Пройдено 0 из 2')).toBeInTheDocument()
    expect(
      within(toc())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Первая статья', 'Вторая статья', 'Третья статья', 'Четвёртая статья'])
  })

  it('«Дальше» — статья пройдена, следующая открыта с начала и с фокусом на названии', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/learning')
    await opened('Первая статья')

    const next = screen.getByRole('link', { name: 'Дальше' })
    expect(next).toHaveAttribute('data-tip', 'Вторая статья')
    await user.click(next)

    const region = await opened('Вторая статья')
    expect(within(region).getByRole('heading', { level: 2 })).toHaveFocus()
    expect(region.scrollTop).toBe(0)
    expect(router.state.location.search).toEqual({ panel: 'two' })
    expect(within(toc()).getByText('Пройдено 1 из 2')).toBeInTheDocument()
    expect(within(toc()).getByRole('link', { name: /^Первая статья/ })).toHaveTextContent(
      'Первая статьяПройден',
    )
    expect(useLessonProgress.getState().done).toEqual(['one'])
  })

  it('«Дальше» отмечает пройденными только статьи «Начать»; у последней статьи «Дальше» нет', async () => {
    const user = userEvent.setup()
    renderApp('/learning?panel=three')
    await opened('Третья статья')

    await user.click(screen.getByRole('link', { name: 'Дальше' }))
    await opened('Четвёртая статья')

    expect(useLessonProgress.getState().done).toEqual([])
    expect(screen.queryByRole('link', { name: 'Дальше' })).not.toBeInTheDocument()
  })

  it('«Пройден» и «Пройдено …» — только о статьях «Начать»', async () => {
    useLessonProgress.setState({ done: ['three'], places: {} })

    renderApp('/learning')
    await opened('Первая статья')

    expect(within(toc()).getByText('Пройдено 0 из 2')).toBeInTheDocument()
    expect(within(toc()).getByRole('link', { name: 'Третья статья' })).toHaveTextContent(
      /^Третья статья$/,
    )
  })

  it('открытая статья ещё раз — снова прежняя, на прежнем месте; прежней нет — открытая остаётся', async () => {
    const user = userEvent.setup()
    renderApp('/learning')
    const first = await opened('Первая статья')

    await user.click(within(toc()).getByRole('link', { name: 'Первая статья' }))
    expect(screen.getByRole('region', { name: 'Первая статья' })).toBeInTheDocument()

    first.scrollTop = 240
    fireEvent.scroll(first)
    await user.click(within(toc()).getByRole('link', { name: 'Вторая статья' }))
    const second = await opened('Вторая статья')
    expect(second.scrollTop).toBe(0)
    expect(within(second).getByRole('heading', { level: 2 })).toHaveFocus()

    await user.click(within(toc()).getByRole('link', { name: 'Вторая статья' }))
    const back = await opened('Первая статья')
    expect(back.scrollTop).toBe(240)
    expect(within(toc()).getByRole('link', { name: 'Первая статья' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('обновили страницу — та же статья на том же месте', async () => {
    useLessonProgress.setState({ done: [], places: { two: 180 } })

    renderApp('/learning?panel=two')

    expect((await opened('Вторая статья')).scrollTop).toBe(180)
  })

  it('прежнее место держится, пока статья дорисовывается; своя прокрутка его отпускает', async () => {
    const observed: [Element, () => void][] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        readonly notify: () => void
        constructor(notify: () => void) {
          this.notify = notify
        }
        observe(target: Element) {
          observed.push([target, this.notify])
        }
        unobserve = () => undefined
        disconnect = () => undefined
      },
    )
    useLessonProgress.setState({ done: [], places: { two: 180 } })
    renderApp('/learning?panel=two')
    const column = await opened('Вторая статья')
    const resize = () =>
      act(() => {
        for (const [target, notify] of observed) {
          if (column.contains(target)) notify()
        }
      })

    // Статья ещё растёт, браузер прижал прокрутку к верху — кабинет возвращает прежнее место.
    column.scrollTop = 0
    resize()
    expect(column.scrollTop).toBe(180)

    fireEvent.wheel(column)
    column.scrollTop = 40
    resize()
    expect(column.scrollTop).toBe(40)
    vi.unstubAllGlobals()
  })

  it('прокрутка статьи — текущий пункт тот, чей верх дошёл до верха колонки', async () => {
    renderApp('/learning?panel=one')
    const column = await opened('Первая статья')
    const parts = screen.getByRole('navigation', { name: 'В этой статье' })
    // До низа статьи далеко: пункт «Два» дошёл до верха колонки, «Раз» ушёл выше.
    Object.defineProperty(column, 'scrollHeight', { configurable: true, value: 3000 })
    Object.defineProperty(column, 'clientHeight', { configurable: true, value: 800 })
    const tops = { Раз: -400, Два: 20 }
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        const top = Object.entries(tops).find(([lead]) => this.textContent?.startsWith(lead))
        return new DOMRect(0, top?.[1] ?? 0, 600, 100)
      })

    // Прокрутка на месте, куда статью поставил кабинет, текущий пункт не пересчитывает.
    fireEvent.scroll(column)
    expect(within(parts).getByRole('link', { name: 'Раз' })).toHaveAttribute(
      'aria-current',
      'location',
    )

    column.scrollTop = 500
    fireEvent.scroll(column)

    expect(within(parts).getByRole('link', { name: 'Два' })).toHaveAttribute(
      'aria-current',
      'location',
    )
    expect(within(parts).getByRole('link', { name: 'Раз' })).not.toHaveAttribute('aria-current')
    rect.mockRestore()
  })
})
