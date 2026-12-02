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

// Встроенные проекты кабинета — по описи образа и в её порядке: «stit-core» с картой по умолчанию «Как работать со
// stit-core» и «Сеть клиник» с тремя картами примера шаблона. Все карты правимые.
const PROJECTS = [
  {
    id: '00000000-0000-4000-8000-000000000002',
    org: 'stit-core',
    name: 'stit-core',
    origin: 'builtin',
    maps: [
      { map: 'kak-rabotat', name: 'Как работать со stit-core', status: 'draft', default: true },
    ],
  },
  {
    id: CLINIC_ID,
    org: 'clinic',
    name: 'Сеть клиник',
    origin: 'builtin',
    maps: [
      {
        map: 'zapis-k-vrachu',
        name: 'Запись к врачу',
        status: 'draft',
        version: 7,
        pending: 2,
        lastChangeAt: '2026-11-30 18:40',
        lastChangeBy: 'агент',
      },
      { map: 'dozvon-v-kliniku', name: 'Дозвон в клинику', status: 'draft' },
      { map: 'zabor-biomateriala', name: 'Забор биоматериала', status: 'stable' },
    ],
  },
]

type MapSeed = { map: string; name: string; status: string } & Parameters<DB['map']['create']>[0]

function makeMap(db: DB, project: { id: string }, position: number, map: MapSeed) {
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
    // Папку карты загрузили из файлов.
    loadedAt: SEEDED_AT,
    ...map,
  })
}

export function seedProjects(db: DB) {
  for (const [position, { maps, ...project }] of PROJECTS.entries()) {
    db.project.create({ ...project, position, state: 'active', createdAt: SEEDED_AT })
    for (const [position, map] of maps.entries()) makeMap(db, project, position, map)
  }
}

// Объём кратно больше наполненного и больше страницы списка в сотню: 120 проектов, 150 карт «Сети клиник».
export function seedOverflow(db: DB) {
  for (let index = 1; index <= 147; index += 1) {
    const map = { map: `karta-${index}`, name: `Карта ${index}`, status: 'draft' }
    makeMap(db, { id: CLINIC_ID }, 2 + index, map)
  }
  for (let index = 1; index <= 118; index += 1) {
    db.project.create({
      id: `00000000-0000-4000-8000-${String(100 + index).padStart(12, '0')}`,
      org: `proekt-${index}`,
      name: `Проект ${index}`,
      origin: 'connected',
      position: 0,
      state: 'active',
      createdAt: SEEDED_AT,
    })
  }
}
