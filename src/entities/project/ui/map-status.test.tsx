import { render } from '@testing-library/react'
import { MapStatus } from './map-status'

describe('MapStatus', () => {
  it.each([
    ['draft', false, 'черновик'],
    ['stable', false, 'устойчивая'],
    ['stable', true, 'только чтение'],
    ['draft', true, 'только чтение'],
  ] as const)('%s, только чтение: %s — «%s»', (status, readOnly, text) => {
    const { container } = render(<MapStatus status={status} readOnly={readOnly} />)
    expect(container).toHaveTextContent(text)
  })
})
