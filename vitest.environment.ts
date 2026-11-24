import type { Environment } from 'vitest/runtime'
import { builtinEnvironments } from 'vitest/runtime'

// happy-dom для DOM, сеть — родная Node. Окружение happy-dom подменяет fetch, Request, Response и Headers
// своими классами, а MSW в Node рассчитан на родные: с классами happy-dom 16 ответ обработчика приходит с
// запертым телом («ReadableStream is locked»), с классами happy-dom 20 обработчик не видит cookie документа.
const NATIVE = ['fetch', 'Request', 'Response', 'Headers', 'AbortController', 'AbortSignal']

export default {
  name: 'happy-dom-native-fetch',
  viteEnvironment: 'client',
  async setup(global: Record<string, unknown>, options) {
    const natives = NATIVE.map((key) => [key, global[key]] as const)
    const env = await builtinEnvironments['happy-dom'].setup(global, options)
    for (const [key, value] of natives) {
      Object.defineProperty(global, key, { value, writable: true, configurable: true })
    }
    return env
  },
} satisfies Environment
