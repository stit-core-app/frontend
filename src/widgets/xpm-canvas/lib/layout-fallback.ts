import type { LayoutAnswer, LayoutRequest } from './layout-job'

type Job = (request: LayoutRequest) => LayoutAnswer

// Запасной путь раскладки — без воркера, в потоке экрана. В браузере код раскладки есть в воркере, поэтому здесь он
// грузится отдельно и только когда нужен; загруженный считает сразу.
let job: Job | null = null

export const loadedJob = (): Job | null => job

export async function loadJob(): Promise<Job> {
  job ??= (await import('./layout-job')).layOutJob
  return job
}
