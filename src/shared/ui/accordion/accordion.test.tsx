import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Accordion } from './accordion'

describe('Accordion', () => {
  it('раздел раскрыт: заголовок h3 с кнопкой, тело — область с его именем', async () => {
    const { container } = render(
      <Accordion title="Линии: 2">
        <p>Откуда</p>
      </Accordion>,
    )

    const head = screen.getByRole('button', { name: 'Линии: 2' })
    expect(head).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('heading', { level: 3, name: 'Линии: 2' })).toContainElement(head)
    const body = screen.getByRole('region', { name: 'Линии: 2' })
    expect(head).toHaveAttribute('aria-controls', body.id)
    expect(body).not.toHaveAttribute('inert')
    expect(screen.getByText('Откуда')).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('нажатие сворачивает и снова раскрывает; свёрнутое тело — inert', async () => {
    const user = userEvent.setup()
    const opened: boolean[] = []
    render(
      <Accordion title="Свойства" onOpenChange={(open) => opened.push(open)}>
        <button type="button">Дорожка</button>
      </Accordion>,
    )
    const head = screen.getByRole('button', { name: 'Свойства' })

    await user.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('region', { name: 'Свойства' })).toHaveAttribute('inert')

    await user.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('region', { name: 'Свойства' })).not.toHaveAttribute('inert')
    expect(opened).toEqual([false, true])
  })

  it('свёрнут с начала, если так сказал потребитель', () => {
    render(
      <Accordion title="История правок" defaultOpen={false} level={4}>
        <p>Запись</p>
      </Accordion>,
    )

    expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent('История правок')
    expect(screen.getByRole('button', { name: 'История правок' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('раскрытием управляет потребитель: без его ответа раздел не меняется', async () => {
    const user = userEvent.setup()
    function Panel() {
      const [open, setOpen] = useState(false)
      const [asked, setAsked] = useState(0)
      return (
        <>
          <Accordion title="Связи с методами" open={open} onOpenChange={() => setAsked(asked + 1)}>
            <p>Нет связей</p>
          </Accordion>
          <button type="button" onClick={() => setOpen(true)}>
            К связям
          </button>
          <output>{asked}</output>
        </>
      )
    }
    render(<Panel />)
    const head = screen.getByRole('button', { name: 'Связи с методами' })

    await user.click(head)
    expect(head).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('status')).toHaveTextContent('1')

    await user.click(screen.getByRole('button', { name: 'К связям' }))
    expect(head).toHaveAttribute('aria-expanded', 'true')
  })

  it('«+» добавляет запись и раздел не сворачивает', async () => {
    const user = userEvent.setup()
    const added: string[] = []
    const { container } = render(
      <Accordion title="Вход" add={{ label: 'Добавить вход', onAdd: () => added.push('вход') }}>
        <p>направление</p>
      </Accordion>,
    )

    await user.click(screen.getByRole('button', { name: 'Добавить вход' }))
    expect(added).toEqual(['вход'])
    expect(screen.getByRole('button', { name: 'Вход' })).toHaveAttribute('aria-expanded', 'true')
    await expectNoA11yViolations(container)
  })
})
