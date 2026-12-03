import { render } from '@testing-library/react'
import { MapStatus } from './map-status'

describe('MapStatus', () => {
  it.each([
    ['stable', false, ', устойчивая'],
    ['stable', true, ', только для чтения'],
    ['draft', true, ', только для чтения'],
  ] as const)('%s, только для чтения: %s — «%s»', (status, readOnly, text) => {
    const { container } = render(<MapStatus status={status} readOnly={readOnly} />)
    expect(container).toHaveTextContent(text)
  })

  it('у черновика слова нет: это обычное состояние карты', () => {
    const { container } = render(<MapStatus status="draft" readOnly={false} />)
    expect(container).toBeEmptyDOMElement()
  })
})
