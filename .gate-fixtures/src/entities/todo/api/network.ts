// Сеть — только через apiClient, хранилище — только через обёртку: каждая форма обращения — ошибка.
export async function forms(token: string): Promise<void> {
  await fetch('/api/v1/todos')
  localStorage.setItem('access_token', token)
  sessionStorage.setItem('access_token', token)
  const request = new XMLHttpRequest()
  request.open('GET', '/api/v1/todos')
  await window.fetch('/api/v1/todos')
  await globalThis.fetch('/api/v1/todos')
  await self.fetch('/api/v1/todos')
  await window?.fetch('/api/v1/todos')
  window['localStorage'].setItem('access_token', token)
  const { localStorage: store } = window
  store.setItem('access_token', token)
  const { fetch: rawFetch } = globalThis
  await rawFetch('/api/v1/todos')
}

// Законно: адрес, крипто и location — не сеть и не хранилище.
export function legal(): string {
  const { location } = window
  return `${window.location.href}${location.pathname}${globalThis.crypto.randomUUID()}`
}
