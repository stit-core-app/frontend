import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { layoutMap } from '../lib/layout'
import { lane, makeMap, point, sizeOf } from '../testing'
import { NoticeAtSign } from './map-notice'

const LAYOUT = layoutMap(
  makeMap({ lanes: [lane('a')], nodes: [point('1', 'a'), point('2', 'a')] }),
  (key) => sizeOf(key),
)
const NOTICE = {
  text: 'Кабинет не записал правку, но она не пропала — повторите',
  actions: <button type="button">Повторить</button>,
}

describe('сообщение у знака', () => {
  it('над знаком — сообщение с действиями; правка лежит на карте — у знака «Не записано»', async () => {
    const { container } = render(
      <NoticeAtSign notice={{ ...NOTICE, pending: true }} node="2" layout={LAYOUT} />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE.text)
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument()
    expect(screen.getByText('Не записано')).toBeInTheDocument()
    // Место сообщения ролей не имеет — его видно по разметке: левый верхний угол квадрата знака.
    const sign = LAYOUT.nodes.find(({ node }) => node.id === '2')
    expect(container.innerHTML).toContain(
      `style="left: ${((sign?.x ?? 0) - 0.5) * 32}px; top: ${((sign?.y ?? 0) - 0.5) * 32}px;"`,
    )
    await expectNoA11yViolations(container)
  })

  it('правки на карте нет — отметки нет; знака нет — нет и сообщения', () => {
    const { rerender } = render(
      <NoticeAtSign notice={{ ...NOTICE, pending: false }} node="1" layout={LAYOUT} />,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText('Не записано')).not.toBeInTheDocument()

    rerender(<NoticeAtSign notice={{ ...NOTICE, pending: true }} node="18" layout={LAYOUT} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
