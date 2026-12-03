import { factory, nullable, primaryKey } from '@mswjs/data'

// In-memory ORM-зеркало бэкенда: поля — как у его ответов (openapi.json бэкенда), без лишнего для кабинета.
// user/session — учётная запись и вход, project/map — проекты заказчиков и их карты.
export const db = factory({
  user: {
    id: primaryKey(String),
    email: String,
    password: String,
    name: String,
    createdAt: String,
  },
  // Вход — пара cookie, как у бэкенда: короткий доступ и долгое обновление; обновление меняет обе.
  session: {
    access: primaryKey(String),
    refresh: String,
    userId: String,
    createdAt: String,
  },
  // Адрес проекта в кабинете — org: одинаковый на любом устройстве; id — у этой базы.
  project: {
    id: primaryKey(String),
    org: String,
    name: String,
    origin: String,
    // В работе или в архиве — state проекта у бэкенда.
    state: String,
    // Описание проекта для строки списка; нет — строка без описания.
    description: nullable(String),
    // Место встроенного проекта в описи образа: встроенные идут в списке первыми, в её порядке.
    position: Number,
    createdAt: String,
  },
  map: {
    id: primaryKey(String),
    projectId: String,
    map: String,
    name: String,
    status: String,
    readOnly: Boolean,
    // Карта по умолчанию — «Как работать со stit-core» встроенного проекта: к ней кабинет ведёт после первого входа.
    default: Boolean,
    position: Number,
    version: Number,
    pending: Number,
    lastChangeAt: nullable(String),
    lastChangeBy: nullable(String),
    // Последняя загрузка папки из файлов (RFC 3339); загрузки не было — null.
    loadedAt: nullable(String),
    // Пишет ли кабинет файлы карты: open, closed — папка закрыта для записи, unavailable — файлов нет.
    filesWrite: (): string => 'open',
    // Файл слоя в JSON после правок; пусто — карта ещё не правилась, её содержание — из семян.
    content: String,
    // Элементы неразобранных правок агента — по одному на правку, в её порядке: их меняет только разбор правки.
    locked: (): string[] => [],
  },
})

export type DB = typeof db
