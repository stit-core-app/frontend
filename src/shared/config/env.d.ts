// Build-time env (Vite, только VITE_*). Runtime-конфиг — window.__APP_CONFIG__ (index.ts).
// Ключ вне списка — ошибка типов: опечатка в имени переменной не уходит в сборку молча.
interface ViteTypeOptions {
  strictImportMetaEnv: unknown
}

interface ImportMetaEnv {
  readonly VITE_API_MODE?: 'mock' | 'real'
  readonly VITE_API_TARGET?: string
  readonly VITE_MOCK_SCENARIO?:
    | 'empty'
    | 'populated'
    | 'overflow-many'
    | 'loading-initial'
    | 'error-load'
    | 'partial-failure'
    | 'not-found'
    | 'archived-deleted'
    | 'read-only'
    | 'locked'
    | 'stale'
    | 'offline'
    | 'error-action'
    | 'authenticated'
    | 'error'
  readonly VITE_MOCK_DEVTOOLS?: string
}
