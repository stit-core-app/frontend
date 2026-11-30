import { createFileRoute, notFound } from '@tanstack/react-router'
import { projectQueryOptions } from '@/entities/project'

export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map')({
  loader: async ({ context, params }) => {
    const project = await context.queryClient.fetchQuery(projectQueryOptions(params.project))
    const map = project?.maps.find(({ slug }) => slug === params.map)
    if (!map) throw notFound()
    return map
  },
})
