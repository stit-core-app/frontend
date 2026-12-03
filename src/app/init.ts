import { queryClient } from '@/app/providers'
import { sessionQueryOptions } from '@/entities/session'
import { runtimeConfig } from '@/shared/config'
import { initI18n } from '@/shared/i18n'
import { initObservability } from '@/shared/observability'

// Шрифты кабинета — прямое начертание и курсив, кириллица и латиница: грузятся с запуска, а не когда на экране
// появится текст, — холст ждёт их до замера.
const FONTS = ['1em "Noto Sans"', 'italic 1em "Noto Sans"']
const FONT_SAMPLE = 'АаAa'

function loadFonts(): void {
  if (!('fonts' in document)) return
  for (const font of FONTS) void document.fonts.load(font, FONT_SAMPLE).catch(() => undefined)
}

// Bootstrap до рендера: каталог строк и MSW в mock-режиме (dynamic import → tree-shake в проде) — рядом, не друг за
// другом; сессию спрашиваем, как только поднялся API, а не после первой отрисовки. Sentry/web-vitals, шрифты.
export async function bootstrap(): Promise<void> {
  initObservability()
  loadFonts()
  let api: Promise<void> = Promise.resolve()
  if (runtimeConfig.API_MODE === 'mock') {
    api = import('@/shared/api/mock').then(({ startMockWorker }) => startMockWorker())
  }
  void api.then(() => queryClient.prefetchQuery(sessionQueryOptions)).catch(() => undefined)
  await Promise.all([initI18n(), api])
}
