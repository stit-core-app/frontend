import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ScreenStub } from '@/shared/ui/screen-stub'

const mapRoute = getRouteApi('/_cabinet/projects/$project/maps/$map')

export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/version')({
  component: MapVersionPage,
})

function MapVersionPage() {
  const { name } = mapRoute.useLoaderData()
  return <ScreenStub title={`Версия карты «${name}»`} />
}
