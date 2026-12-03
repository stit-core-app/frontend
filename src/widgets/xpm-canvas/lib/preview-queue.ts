import type { LayoutAnswer, LayoutRequest } from './layout-job'
import { LayoutRunner, layoutStore, layoutWorker, reckon } from './layout-runner'

// Миниатюр на странице много, а воркер у них один: раскладки считаются по очереди, и новая не останавливает ту,
// что считается. Ненужная к своей очереди — карточки уже нет — пропускается.
let runner: LayoutRunner | null = null
let tail: Promise<unknown> = Promise.resolve()

export function previewLayout(
  request: LayoutRequest,
  wanted: () => boolean,
): Promise<LayoutAnswer | null> {
  const next = tail.then(async () => {
    if (!wanted()) return null
    // Без воркера — в потоке экрана; код раскладки грузится только тогда: в браузере он в воркере.
    if (typeof Worker === 'undefined') return (await import('./layout-job')).layOutJob(request)
    runner ??= new LayoutRunner(layoutWorker)
    return reckon(runner, layoutStore, request, wanted)
  })
  // очередь идёт дальше и после сбоя расчёта
  tail = Promise.allSettled([next])
  return next
}
