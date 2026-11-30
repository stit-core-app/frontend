import { createFileRoute, notFound } from '@tanstack/react-router'
import { projectQueryOptions } from '@/entities/project'

export const Route = createFileRoute('/_cabinet/projects/$project')({
  staticData: { section: 'map' },
  loader: async ({ context, params }) => {
    const project = await context.queryClient.fetchQuery(projectQueryOptions(params.project))
    if (!project) throw notFound()
    return project
  },
})
