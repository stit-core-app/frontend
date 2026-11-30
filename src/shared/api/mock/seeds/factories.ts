import { faker } from '@faker-js/faker'
import type { DB } from '../db'

faker.seed(42)

export function makeUser(db: DB, overrides: Partial<Parameters<DB['user']['create']>[0]> = {}) {
  return db.user.create({
    id: faker.string.uuid(),
    login: '',
    email: faker.internet.email().toLowerCase(),
    password: 'password123',
    name: faker.person.fullName(),
    avatarUrl: faker.datatype.boolean(0.4) ? faker.image.avatar() : null,
    createdAt: faker.date.past().toISOString(),
    ...overrides,
  })
}

export function makeTodo(db: DB, ownerId: string, done = false) {
  return db.todo.create({
    id: faker.string.uuid(),
    title: faker.hacker.phrase(),
    done,
    createdAt: faker.date.recent().toISOString(),
    ownerId,
  })
}

// Проекты и карты — как в макете: учебная «Клиника» и встроенный «stit-core» с картой только для чтения.
const PROJECTS = [
  {
    slug: 'klinika',
    name: 'Клиника',
    maps: [
      { slug: 'dozvon-v-kliniku', name: 'Дозвон в клинику', status: 'draft' },
      { slug: 'zabor-biomateriala', name: 'Забор биоматериала', status: 'stable' },
      { slug: 'zapis-k-vrachu', name: 'Запись к врачу', status: 'draft' },
    ],
  },
  {
    slug: 'stit-core',
    name: 'stit-core',
    maps: [
      {
        slug: 'kak-rabotat',
        name: 'Как работать со stit-core',
        status: 'stable',
        readOnly: true,
      },
    ],
  },
]

export function seedProjects(db: DB) {
  for (const { maps, ...project } of PROJECTS) {
    db.project.create(project)
    for (const [position, map] of maps.entries()) {
      db.map.create({
        id: `${project.slug}/${map.slug}`,
        projectSlug: project.slug,
        position,
        readOnly: false,
        ...map,
      })
    }
  }
}
