import type { LayoutAnswer, LayoutRequest } from './layout-job'
import { type PackedLayout, remember } from './layout-memory'
import { LayoutStore } from './layout-store'

// Воркер раскладки: адрес записан так, что сборщик узнаёт его и собирает воркер отдельным файлом.
export const layoutWorker = () =>
  new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' })

// Раскладки в браузере — у окна карты и миниатюр одни. Только в сборке: адрес этого модуля несёт хеш чанка, а в чанке —
// адрес воркера с хешем кода раскладки; у dev-сервера адрес модуля с новым кодом тот же.
export const layoutStore = import.meta.env.DEV ? null : new LayoutStore(import.meta.url)

interface Busy {
  key: string
  answer: Promise<LayoutAnswer | null>
  settle: (answer: LayoutAnswer | null) => void
}

// Фоновый расчёт раскладок одного холста — в своём воркере. Новый запрос, пока считается прежний, останавливает
// воркер: ответ на прежний уже не нужен. Запрос с тем же ключом ждёт тот же ответ.
export class LayoutRunner {
  readonly #start: () => Worker
  #worker: Worker | null = null
  #busy: Busy | null = null

  constructor(start: () => Worker) {
    this.#start = start
  }

  // Ответ воркера или null, если запрос остановили.
  run(request: LayoutRequest): Promise<LayoutAnswer | null> {
    if (this.#busy?.key === request.key) return this.#busy.answer
    if (this.#busy) this.stop()
    const { promise, resolve } = Promise.withResolvers<LayoutAnswer | null>()
    this.#busy = { key: request.key, answer: promise, settle: resolve }
    this.#worker ??= this.#spawn()
    this.#worker.postMessage(request)
    return promise
  }

  stop() {
    this.#worker?.terminate()
    this.#worker = null
    this.#busy?.settle(null)
    this.#busy = null
  }

  #spawn(): Worker {
    const worker = this.#start()
    worker.addEventListener('message', (event: MessageEvent<LayoutAnswer>) =>
      this.#done(event.data),
    )
    // Воркер упал — тот же отказ, что у сбоя раскладки; следующий запрос поднимет новый.
    worker.addEventListener('error', (event) => {
      event.preventDefault()
      const key = this.#busy?.key ?? ''
      this.#worker = null
      worker.terminate()
      this.#done({ key, error: event.message })
    })
    return worker
  }

  #done(answer: LayoutAnswer) {
    const busy = this.#busy
    if (busy?.key !== answer.key) return
    this.#busy = null
    busy.settle(answer)
  }
}

// Раскладки в браузере: память между открытиями кабинета.
interface Kept {
  recall: (key: string) => Promise<PackedLayout | undefined>
  keep: (key: string, layout: PackedLayout) => Promise<void>
}

// Раскладка из памяти браузера или из воркера; посчитанная — в память вкладки и браузера. wanted — нужен ли ещё
// ответ: пока читали память браузера, мог прийти новый запрос, и тогда воркер не трогают.
export async function reckon(
  runner: LayoutRunner,
  store: Kept | null,
  request: LayoutRequest,
  wanted: () => boolean,
): Promise<LayoutAnswer | null> {
  const kept = await store?.recall(request.key)
  if (kept) {
    remember(request.key, kept)
    return { key: request.key, layout: kept }
  }
  if (!wanted()) return null
  const answer = await runner.run(request)
  if (answer && 'layout' in answer) {
    remember(request.key, answer.layout)
    void store?.keep(request.key, answer.layout)
  }
  return answer
}
