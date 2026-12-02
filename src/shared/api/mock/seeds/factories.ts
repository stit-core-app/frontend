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

export const CLINIC_ID = '00000000-0000-4000-8000-000000000001'

const SEEDED_AT = '2026-11-29T10:00:00Z'

// Проекты и карты — как в макете: учебная «Клиника» и встроенный «stit-core» с картой по умолчанию только для чтения.
const PROJECTS = [
  {
    id: CLINIC_ID,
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
        default: true,
      },
    ],
  },
]

type MapSeed = { map: string; name: string; status: string } & Parameters<DB['map']['create']>[0]

function makeMap(db: DB, project: { id: string; origin: string }, position: number, map: MapSeed) {
  db.map.create({
    id: `${project.id}/${map.map}`,
    projectId: project.id,
    position,
    readOnly: false,
    default: false,
    version: 1,
    pending: 0,
    lastChangeAt: null,
    lastChangeBy: null,
    // Папки проектов заказчика загрузил агент; встроенные карты кабинета из файлов не загружают.
    loadedAt: project.origin === 'builtin' ? null : SEEDED_AT,
    ...map,
  })
}

export function seedProjects(db: DB) {
  for (const { maps, ...project } of PROJECTS) {
    db.project.create({ ...project, state: 'active', createdAt: SEEDED_AT })
    for (const [position, map] of maps.entries()) makeMap(db, project, position, map)
  }
}

// Объём кратно больше наполненного и больше страницы списка в сотню: 120 проектов, 150 карточек «Клиники» — ссылка
// на «Как работать» и 149 своих карт.
export function seedOverflow(db: DB) {
  for (let index = 1; index <= 146; index += 1) {
    const map = { map: `karta-${index}`, name: `Карта ${index}`, status: 'draft' }
    makeMap(db, { id: CLINIC_ID, origin: 'connected' }, 2 + index, map)
  }
  for (let index = 1; index <= 118; index += 1) {
    db.project.create({
      id: `00000000-0000-4000-8000-${String(100 + index).padStart(12, '0')}`,
      org: `proekt-${index}`,
      name: `Проект ${index}`,
      origin: 'connected',
      state: 'active',
      createdAt: SEEDED_AT,
    })
  }
}
