import { useLingui } from '@lingui/react'
import { useQueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@/shared/i18n'
import { AppProviders, queryClient } from './index'

describe('queryClient', () => {
  it('запрос повторяется один раз, мутация не повторяется', () => {
    const { queries, mutations } = queryClient.getDefaultOptions()

    expect(queries).toMatchObject({ retry: 1, staleTime: 30_000, refetchOnWindowFocus: false })
    expect(mutations).toMatchObject({ retry: 0 })
  })
})

describe('AppProviders', () => {
  it('даёт детям клиент запросов приложения и активную локаль', async () => {
    await initI18n()
    function Probe() {
      const sameClient = useQueryClient() === queryClient
      const { i18n: provided } = useLingui()
      return <p>{`${String(sameClient)} ${provided.locale} ${String(provided === i18n)}`}</p>
    }

    render(
      <AppProviders>
        <Probe />
      </AppProviders>,
    )

    expect(await screen.findByText('true ru true')).toBeInTheDocument()
  })
})
