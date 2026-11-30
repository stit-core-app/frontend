import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ScreenStub } from '@/shared/ui/screen-stub'

const mapRoute = getRouteApi('/_cabinet/projects/$project/maps/$map')

export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/files')({
  staticData: { section: 'files' },
  component: MapFilesPage,
})

function MapFilesPage() {
  const { name } = mapRoute.useLoaderData()
  return <ScreenStub title={`Файлы карты «${name}»`} />
}
