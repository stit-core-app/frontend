import { HttpResponse, http } from 'msw'
import type { DB } from '../db'
import clinicMap from '../seeds/clinic-map.json' with { type: 'json' }

// Учебная карта слоя КПО — пример «Запись к врачу» скилла xpm-deep-dive, один в один: содержимое map.yaml в JSON.
const MAPS = new Map<string, unknown>([['clinic/zapis-k-vrachu', clinicMap]])

export function mapHandlers(db: DB) {
  return [
    http.get('/api/v1/projects/:project/maps/:map', ({ params, cookies }) => {
      const sessionId = cookies.app_session
      if (!sessionId) return new HttpResponse(null, { status: 401 })
      const session = db.session.findFirst({ where: { id: { equals: sessionId } } })
      if (!session) return new HttpResponse(null, { status: 401 })

      const project = String(params.project)
      const slug = String(params.map)
      const content = MAPS.get(`${project}/${slug}`)
      if (content === undefined) return new HttpResponse(null, { status: 404 })
      return HttpResponse.json({ project, slug, content })
    }),
  ]
}
