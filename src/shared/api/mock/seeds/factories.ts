import { faker } from '@faker-js/faker'
import type { DB } from '../db'

faker.seed(42)

export function makeUser(db: DB, overrides: Partial<Parameters<DB['user']['create']>[0]> = {}) {
  return db.user.create({
    id: faker.string.uuid(),
    email: faker.internet.email().toLowerCase(),
    password: 'password123',
    name: faker.person.fullName(),
    createdAt: faker.date.past().toISOString(),
    ...overrides,
  })
}

let issued = 0

// Пара токенов входа: каждый вход и каждое обновление выдают новую.
export function makeSession(db: DB, userId: string, suffix?: string) {
  issued += 1
  const tokens = suffix ?? String(issued)
  return db.session.create({
    access: `access-${tokens}`,
    refresh: `refresh-${tokens}`,
    userId,
    createdAt: new Date().toISOString(),
  })
}

// Проекты и карты — как в макете: учебная «Клиника» и встроенный «stit-core» с картой только для чтения.
const PROJECTS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    org: 'klinika',
    name: 'Клиника',
    origin: 'connected',
    maps: [
      { map: 'dozvon-v-kliniku', name: 'Дозвон в клинику', status: 'draft' },
      { map: 'zabor-biomateriala', name: 'Забор биоматериала', status: 'stable' },
      {
        map: 'zapis-k-vrachu',
        name: 'Запись к врачу',
        status: 'draft',
        version: 7,
        pending: 2,
        lastChangeAt: '2026-11-30 18:40',
        lastChangeBy: 'агент',
      },
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    org: 'stit-core',
    name: 'stit-core',
    origin: 'builtin',
    maps: [
      {
        map: 'kak-rabotat',
        name: 'Как работать со stit-core',
        status: 'stable',
        readOnly: true,
      },
    ],
  },
]

export function seedProjects(db: DB) {
  for (const { maps, ...project } of PROJECTS) {
    db.project.create({ ...project, createdAt: '2026-11-29T10:00:00Z' })
    for (const [position, map] of maps.entries()) {
      db.map.create({
        id: `${project.id}/${map.map}`,
        projectId: project.id,
        position,
        readOnly: false,
        version: 1,
        pending: 0,
        lastChangeAt: null,
        lastChangeBy: null,
        // Папки проектов заказчика загрузил агент; встроенные карты кабинета из файлов не загружают.
        loadedAt: project.origin === 'builtin' ? null : '2026-11-29T10:00:00Z',
        ...map,
      })
    }
  }
}
