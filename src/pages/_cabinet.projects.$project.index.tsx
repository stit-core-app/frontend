import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ScreenStub } from '@/shared/ui/screen-stub'

const projectRoute = getRouteApi('/_cabinet/projects/$project')

export const Route = createFileRoute('/_cabinet/projects/$project/')({
  component: ProjectMapsPage,
})

function ProjectMapsPage() {
  const { name } = projectRoute.useLoaderData()
  return <ScreenStub title={`Карты проекта «${name}»`} />
}
