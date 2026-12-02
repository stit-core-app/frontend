import { z } from 'zod'
import type { PackedLayout } from './layout-memory'

// Раскладки в браузере (IndexedDB): новое открытие карты — без расчёта. Запись — под версией кода раскладки: адрес
// модуля в сборке несёт хеш содержимого, и с новым кодом прежние раскладки не подходят. Хранилища нет, оно не
// открылось или запись не та — раскладку считают заново.
const DATABASE = 'xpm-layouts'
const STORE = 'layouts'
// Раскладок больше — хранилище очищается целиком: это память, а не данные.
const LIMIT = 64

const Num = z.number()
const PointSchema = z.tuple([Num, Num])
const BoxSchema = z.tuple([Num, Num, Num, Num])
const WireSchema = z.object({
  n: Num,
  kind: z.enum(['flow', 'touch', 'leg']),
  from: z.string(),
  to: z.string(),
  dashed: z.boolean(),
  back: z.boolean(),
  sync: z.boolean(),
  label: z.string(),
  channel: z.string(),
  delay: z.object({ time: z.string(), reason: z.string() }).nullable(),
  slant: z.boolean(),
  row: Num.nullable(),
  vertex: z.enum(['R', 'L', 'U', 'D']).nullable(),
})
const TEXT_KINDS = [
  'stage',
  'row',
  'corridor',
  'joint',
  'branch',
  'line',
  'delay',
  'channel',
  'zone',
  'unknown',
] as const

const PackedSchema = z.object({
  level: z.enum(['details', 'overview']),
  step: Num,
  width: Num,
  height: Num,
  lanes: z.array(z.object({ id: z.string(), top: Num, bottom: Num })),
  nodes: z.array(z.object({ id: z.string(), x: Num, y: Num, strip: Num.nullable() })),
  lines: z.array(
    z.object({
      wire: WireSchema,
      points: z.array(PointSchema),
      arrow: z.boolean(),
      gap: z.object({ segment: Num, box: BoxSchema }).nullable(),
    }),
  ),
  legs: z.array(z.tuple([PointSchema, PointSchema])),
  zones: z.array(
    z.object({ id: z.string(), unknown: z.boolean(), lane: z.string(), box: BoxSchema }),
  ),
  corridors: z.array(z.object({ id: z.string(), x0: Num, x1: Num, y: Num, open: z.boolean() })),
  texts: z.array(
    z.object({
      kind: z.enum(TEXT_KINDS),
      key: z.string(),
      box: BoxSchema,
      width: Num.exactOptional(),
    }),
  ),
  missed: z.array(WireSchema),
  journal: z.array(z.string()),
}) satisfies z.ZodType<PackedLayout>

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error(DATABASE))
  })

export class LayoutStore {
  readonly #version: string
  #database: Promise<IDBDatabase> | null = null

  constructor(version: string) {
    this.#version = version
  }

  async recall(key: string): Promise<PackedLayout | undefined> {
    try {
      const store = (await this.#open()).transaction(STORE).objectStore(STORE)
      const kept: unknown = await done(store.get(this.#key(key)))
      const parsed = PackedSchema.safeParse(kept)
      return parsed.success ? parsed.data : undefined
    } catch {
      return undefined
    }
  }

  async keep(key: string, layout: PackedLayout) {
    try {
      const store = (await this.#open()).transaction(STORE, 'readwrite').objectStore(STORE)
      if ((await done(store.count())) >= LIMIT) await done(store.clear())
      await done(store.put(layout, this.#key(key)))
    } catch {
      // Не записалось — раскладку посчитают заново в следующий раз.
    }
  }

  #key(key: string) {
    return `${this.#version} ${key}`
  }

  #open(): Promise<IDBDatabase> {
    this.#database ??= new Promise<IDBOpenDBRequest>((resolve) => {
      const open = indexedDB.open(DATABASE, 1)
      open.onupgradeneeded = () => open.result.createObjectStore(STORE)
      resolve(open)
    }).then(done)
    return this.#database
  }
}
