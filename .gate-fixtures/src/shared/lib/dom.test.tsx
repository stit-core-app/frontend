import { render } from '@testing-library/react'

it('лезет в DOM мимо ролей', () => {
  const { container } = render(<p>текст</p>)
  expect(container.querySelector('p')).not.toBeNull()
})

it.only('забытый only', () => {
  expect(1).toBe(1)
})
