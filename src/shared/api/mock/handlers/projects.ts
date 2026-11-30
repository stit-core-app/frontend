import { HttpResponse, http } from 'msw'
import type { DB } from '../db'

export function projectHandlers(db: DB) {
  return [
    http.get('/api/v1/projects/:project', ({ params, cookies }) => {
      const sessionId = cookies.app_session
      const session = sessionId
        ? db.session.findFirst({ where: { id: { equals: sessionId } } })
        : null
      if (!session) return new HttpResponse(null, { status: 401 })
      const project = db.project.findFirst({ where: { slug: { equals: String(params.project) } } })
      if (!project) return new HttpResponse(null, { status: 404 })
      const maps = db.map.findMany({
        where: { projectSlug: { equals: project.slug } },
        orderBy: { position: 'asc' },
      })
      return HttpResponse.json({
        slug: project.slug,
        name: project.name,
        maps: maps.map(({ slug, name, status, readOnly }) => ({ slug, name, status, readOnly })),
      })
    }),
  ]
}
