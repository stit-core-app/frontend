import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { closeToast, showToast, Toaster } from './index'
import { useToasts } from './model'

afterEach(() => {
  act(() => useToasts.setState({ items: [] }))
  vi.useRealTimers()
})

const shown = () =>
  within(screen.getByRole('list'))
    .queryAllByRole('listitem')
    .map((item) => item.textContent)

describe('уведомления', () => {
  it('без действия гаснет само через 6 с', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => {
      showToast('Выгружено')
    })
    act(() => {
      vi.advanceTimersByTime(5999)
    })
    expect(shown()).toEqual(['Выгружено'])
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(shown()).toEqual([])
  })

  it('с «Отменить» живёт, пока его не отменят: отмена зовёт действие и закрывает уведомление', async () => {
    vi.useFakeTimers()
    const undo = vi.fn()
    render(<Toaster />)
    act(() => {
      showToast('Удалено', { label: 'Отменить', run: undo })
    })
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(shown()).toEqual(['УдаленоОтменить'])

    vi.useRealTimers()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Отменить' }))
    expect(undo).toHaveBeenCalledOnce()
    expect(shown()).toEqual([])
  })

  it('на экране — не больше двух, новое ниже; «Закрыть» и closeToast убирают своё', async () => {
    const user = userEvent.setup()
    const { container } = render(<Toaster />)
    const ids: number[] = []
    act(() => {
      ids.push(showToast('Первое'))
      ids.push(showToast('Второе', { label: 'Отменить', run: () => undefined }))
      ids.push(showToast('Третье'))
    })
    expect(shown()).toEqual(['ВтороеОтменить', 'Третье'])
    await expectNoA11yViolations(container)

    const [, last] = within(screen.getByRole('list')).getAllByRole('listitem')
    await user.click(within(last as HTMLElement).getByRole('button', { name: 'Закрыть' }))
    expect(shown()).toEqual(['ВтороеОтменить'])
    act(() => closeToast(ids[1] ?? 0))
    expect(shown()).toEqual([])
  })
})
