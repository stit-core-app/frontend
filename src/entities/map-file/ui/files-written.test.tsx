import { screen, waitFor } from '@testing-library/react'
import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  renderWithProviders,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { mapFilesQueryKey } from '../api/queries'
import { FilesWrittenStatus } from './files-written'

setupMockApi('populated')

const clinicId = () => db.project.findFirst({ where: { org: { equals: 'klinika' } } })?.id ?? ''

describe('FilesWrittenStatus', () => {
  it('когда кабинет последний раз записал файлы карты — часы и минуты', async () => {
    const at = new Date(2026, 11, 2, 10, 42).toISOString()
    server.use(
      http.get('/api/projects/:id/maps/:map/files', () =>
        HttpResponse.json({
          data: {
            map: 'zapis-k-vrachu',
            name: 'Запись к врачу',
            sync: 'ok',
            written_at: at,
            groups: [],
          },
        }),
      ),
    )
    renderWithProviders(<FilesWrittenStatus project={clinicId()} map="zapis-k-vrachu" />)

    expect(await screen.findByRole('status')).toHaveTextContent('Записано в 10:42')
  })

  it('записи не было — строки нет', async () => {
    const queryClient = createTestQueryClient()
    const { container } = renderWithProviders(
      <FilesWrittenStatus project={clinicId()} map="zabor-biomateriala" />,
      { queryClient },
    )

    await waitFor(() =>
      expect(
        queryClient.getQueryState(mapFilesQueryKey(clinicId(), 'zabor-biomateriala')),
      ).toMatchObject({ status: 'success', fetchStatus: 'idle' }),
    )
    expect(container).toBeEmptyDOMElement()
  })
})
