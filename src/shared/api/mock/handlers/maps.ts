import { HttpResponse, http } from 'msw'
import type { DB } from '../db'
import clinicMap from '../seeds/clinic-map.json' with { type: 'json' }

// Содержание — у «Записи к врачу»: пример скилла xpm-deep-dive один в один, map.yaml в JSON. Остальные карты
// проектов — новые: дорожка без узлов.
const CONTENT = new Map<string, unknown>([['klinika/zapis-k-vrachu', clinicMap]])

const newMap = (name: string, status: string) => ({
  xpm: 4,
  map: { name, modality: 'как есть', status },
  lanes: [{ id: 'uchastnik', name: 'Участник', kind: 'актор' }],
  nodes: [],
})

export function mapHandlers(db: DB) {
  return [
    http.get('/api/v1/projects/:project/maps/:map', ({ params, cookies }) => {
      const sessionId = cookies.app_session
      if (!sessionId) return new HttpResponse(null, { status: 401 })
      const session = db.session.findFirst({ where: { id: { equals: sessionId } } })
      if (!session) return new HttpResponse(null, { status: 401 })

      const map = db.map.findFirst({
        where: {
          projectSlug: { equals: String(params.project) },
          slug: { equals: String(params.map) },
        },
      })
      if (!map) return new HttpResponse(null, { status: 404 })
      return HttpResponse.json({
        project: map.projectSlug,
        slug: map.slug,
        content: CONTENT.get(`${map.projectSlug}/${map.slug}`) ?? newMap(map.name, map.status),
      })
    }),
  ]
}
