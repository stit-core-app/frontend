import { HttpResponse, http } from 'msw'
import type { DB } from '../db'
import { signedIn, unauthorized } from './session'

// Страница списка — как у бэкенда: data, номер, размер и всего.
export function page<T>(items: T[], url: URL) {
  const size = Number(url.searchParams.get('size') ?? 20)
  return { data: items.slice(0, size), page: 1, size, total: items.length }
}

type ProjectRow = ReturnType<DB['project']['getAll']>[number]

// Сведения строки списка — по картам проекта, как у бэкенда: сколько карт, неразобранные правки по всем картам и
// последняя правка в них; правок не было — поля нет, описания нет — тоже.
function factsOf(db: DB, project: ProjectRow) {
  const maps = db.map.findMany({ where: { projectId: { equals: project.id } } })
  const last = maps
    .map(({ lastChangeAt }) => lastChangeAt)
    .filter((at) => at !== null)
    .toSorted()
    .at(-1)
  return {
    ...(project.description !== null && { description: project.description }),
    maps: maps.length,
    pending: maps.reduce((sum, map) => sum + map.pending, 0),
    ...(last !== undefined && { last_change: { at: last } }),
  }
}

// Порядок — как у бэкенда: встроенные первыми, по описи образа; за ними проекты заказчиков по имени, при равных — по
// org.
function byOrder(a: ProjectRow, b: ProjectRow): number {
  const builtin = Number(b.origin === 'builtin') - Number(a.origin === 'builtin')
  if (builtin !== 0) return builtin
  if (a.origin === 'builtin') return a.position - b.position
  return a.name.localeCompare(b.name, 'ru') || a.org.localeCompare(b.org)
}

export function projectHandlers(db: DB) {
  return [
    // Проект по org — адрес проекта в кабинете, одинаковый на любом устройстве.
    http.get('/api/projects', ({ request, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const url = new URL(request.url)
      const org = url.searchParams.get('org')
      const projects =
        org === null
          ? db.project.getAll()
          : db.project.findMany({ where: { org: { equals: org } } })
      return HttpResponse.json(
        page(
          projects.toSorted(byOrder).map((project) => ({
            id: project.id,
            org: project.org,
            name: project.name,
            origin: project.origin,
            state: project.state,
            strategy: `${project.org}/strategy`,
            version: 1,
            created_at: project.createdAt,
            updated_at: project.createdAt,
            ...factsOf(db, project),
          })),
          url,
        ),
      )
    }),
  ]
}
