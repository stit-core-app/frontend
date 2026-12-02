import { HttpResponse, http } from 'msw'
import type { DB } from '../db'
import { signedIn, unauthorized } from './session'

// Страница списка — как у бэкенда: data, номер, размер и всего.
export function page<T>(items: T[], url: URL) {
  const size = Number(url.searchParams.get('size') ?? 20)
  return { data: items.slice(0, size), page: 1, size, total: items.length }
}

type ProjectRow = ReturnType<DB['project']['getAll']>[number]

// Порядок — как у бэкенда: встроенный учебный проект первым, за ним проекты по имени, при равных — по org.
const byOrder = (a: ProjectRow, b: ProjectRow) =>
  Number(b.origin === 'builtin') - Number(a.origin === 'builtin') ||
  a.name.localeCompare(b.name, 'ru') ||
  a.org.localeCompare(b.org)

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
          })),
          url,
        ),
      )
    }),
  ]
}
