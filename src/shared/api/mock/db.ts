import { factory, nullable, primaryKey } from '@mswjs/data'

// In-memory ORM-зеркало сущностей FSD-карты strategy: поля — как у схем сущностей
// (контракт API бэкенда, без него — источник сущности). session/user/todo — учебные слайсы
// шаблона, project/map — проекты заказчиков и их карты для оболочки кабинета.
export const db = factory({
  user: {
    id: primaryKey(String),
    login: String,
    email: String,
    password: String,
    name: String,
    avatarUrl: nullable(String),
    createdAt: String,
  },
  session: {
    id: primaryKey(String),
    userId: String,
    email: String,
    createdAt: String,
  },
  todo: {
    id: primaryKey(String),
    title: String,
    done: Boolean,
    createdAt: String,
    ownerId: String,
  },
  project: {
    slug: primaryKey(String),
    name: String,
  },
  map: {
    id: primaryKey(String),
    projectSlug: String,
    slug: String,
    name: String,
    status: String,
    readOnly: Boolean,
    position: Number,
  },
})

export type DB = typeof db
