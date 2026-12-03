import { fireEvent, render, screen } from '@testing-library/react'
import {
  SidePanelProvider,
  useSidePanelCover,
  useSidePanelCoverReport,
  useSidePanelNode,
} from './slot'

describe('слот панели справа', () => {
  it('ширина под панелью сменилась — лист видит новую, а слот и панель не перерисовываются', () => {
    const drawn = vi.fn()
    function Panel() {
      const report = useSidePanelCoverReport()
      useSidePanelNode()
      drawn()
      return (
        <button type="button" onClick={() => report?.(320)}>
          Панель шире
        </button>
      )
    }
    function Sheet() {
      return <p>{`Под панелью ${useSidePanelCover()} px`}</p>
    }
    render(
      <SidePanelProvider>
        <Panel />
        <Sheet />
      </SidePanelProvider>,
    )
    expect(screen.getByText('Под панелью 0 px')).toBeInTheDocument()
    const before = drawn.mock.calls.length

    fireEvent.click(screen.getByRole('button', { name: 'Панель шире' }))

    expect(screen.getByText('Под панелью 320 px')).toBeInTheDocument()
    expect(drawn).toHaveBeenCalledTimes(before)
  })
})
