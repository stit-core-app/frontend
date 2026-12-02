import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Alert } from './index'

describe('Alert', () => {
  it('слово тяжести — первым, дальше абзацы: что нарушено и как исправить', async () => {
    const { container } = render(
      <Alert tone="error" title="Ошибка" role="alert">
        <p>Точка 6 не связана ни с одной линией тока.</p>
        <p>Добавьте вход или выход.</p>
      </Alert>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      /^ОшибкаТочка 6 не связана ни с одной линией тока\.Добавьте вход или выход\.$/,
    )
    await expectNoA11yViolations(container)
  })

  it('предупреждение и «к сведению» — тоже со словом тяжести; объявлять ли, решает вызов', () => {
    render(
      <>
        <Alert tone="warning" title="Предупреждение">
          <p>У точки 4 нет выхода.</p>
        </Alert>
        <Alert tone="info" title="К сведению" role="status">
          <p>Серая зона 3–4 открыта: это вопрос следующей встречи.</p>
        </Alert>
      </>,
    )
    expect(screen.getByText('Предупреждение')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/^К сведению/)
  })
})
