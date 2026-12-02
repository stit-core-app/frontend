import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ScreenStub } from '@/shared/ui/screen-stub'

const projectRoute = getRouteApi('/_cabinet/projects/$project')

export const Route = createFileRoute('/_cabinet/projects/$project/')({
  staticData: {
    loading: {
      title: 'proekty.karty-v-proekte.loading.title',
      status: 'proekty.karty-v-proekte.loading-initial.status',
    },
  },
  component: ProjectMapsPage,
})

function ProjectMapsPage() {
  const { name } = projectRoute.useLoaderData()
  return <ScreenStub title={`Карты проекта «${name}»`} />
}
