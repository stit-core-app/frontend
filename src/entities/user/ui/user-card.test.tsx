import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { User } from '../model/schema'
import { UserCard } from './user-card'

const user: User = {
  id: 'user-1',
  email: 'anna@example.com',
  name: 'Анна',
  avatarUrl: 'https://cdn.example.com/a.png',
  createdAt: '2024-01-01T00:00:00.000Z',
}

describe('UserCard', () => {
  it('показывает имя, email и аватар — декоративной картинкой', () => {
    render(<UserCard user={user} />)

    expect(screen.getByText('Анна')).toBeInTheDocument()
    expect(screen.getByText('anna@example.com')).toBeInTheDocument()
    // alt="" — картинка декоративная: для скринридера её нет, имя уже названо текстом.
    expect(screen.getByRole('presentation')).toHaveAttribute('src', 'https://cdn.example.com/a.png')
  })

  it('без аватара картинки нет, имя и email на месте', () => {
    render(<UserCard user={{ ...user, avatarUrl: null }} />)

    expect(screen.queryByRole('presentation')).not.toBeInTheDocument()
    expect(screen.getByText('Анна')).toBeInTheDocument()
  })

  it.each([user.avatarUrl, null])('не имеет axe-нарушений (avatarUrl: %s)', async (avatarUrl) => {
    const { container } = render(<UserCard user={{ ...user, avatarUrl }} />)
    await expectNoA11yViolations(container)
  })
})
