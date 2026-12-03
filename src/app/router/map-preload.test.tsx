import { screen, waitFor } from '@testing-library/react'
import { renderApp, setupSmallMap } from '@/app/testing'
import { xpmMapQueryKey } from '@/entities/xpm-map'
import { setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')
setupSmallMap()

const MAP = { project: 'clinic', map: 'zapis-k-vrachu' }
const KEY = xpmMapQueryKey(MAP.project, MAP.map)

async function onProject() {
  const view = renderApp('/projects/clinic')
  await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' })
  expect(view.queryClient.getQueryData(KEY)).toBeUndefined()
  return view
}

describe('карта грузится вместе с маршрутом', () => {
  it('предзагрузка маршрута карты — по наведению на ссылку — подтягивает и саму карту', async () => {
    const { router, queryClient } = await onProject()

    await router.preloadRoute({ to: '/projects/$project/maps/$map', params: MAP })
    await waitFor(() => expect(queryClient.getQueryData(KEY)).toBeDefined())
  })

  it('то же у «Файлов» карты', async () => {
    const { router, queryClient } = await onProject()

    await router.preloadRoute({ to: '/projects/$project/maps/$map/files', params: MAP })
    await waitFor(() => expect(queryClient.getQueryData(KEY)).toBeDefined())
  })

  it('карта на экране — в простое догружается часть панели элемента: первый выбор знака её не ждёт', async () => {
    const { router } = renderApp('/projects/clinic/maps/zapis-k-vrachu')
    const load = vi.spyOn(router, 'loadRouteChunk')

    await screen.findByRole('region', { name: 'Запись к врачу' }, { timeout: 5000 })
    await waitFor(() =>
      expect(load).toHaveBeenCalledWith(
        router.routesById['/_cabinet/projects/$project/maps/$map/_canvas/elements/$element'],
      ),
    )
  })
})
