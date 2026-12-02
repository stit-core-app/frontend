import { type LayoutRequest, layOutJob } from './layout-job'

// Воркер раскладки: карта считается в фоне, поток экрана свободен.
self.addEventListener('message', (event: MessageEvent<LayoutRequest>) => {
  self.postMessage(layOutJob(event.data))
})
