// Известный предел: синтаксическое правило поток данных не прослеживает — псевдоним объекта глобалов,
// window.window и присваивание с деструктуризацией идут мимо. Формы нарочного обхода; в expected.json их нет.
export async function aliases(token: string): Promise<void> {
  const w = window
  await w.fetch('/api/v1/todos')
  await window.window.fetch('/api/v1/todos')
  let storage: Storage
  ;({ localStorage: storage } = window)
  storage.setItem('access_token', token)
  ;({ sessionStorage: storage } = window)
  storage.setItem('access_token', token)
}

// Приведение к Window — тоже предел: ни правило сети, ни ESLint его не ловят.
export function cast(token: string): void {
  ;(window as Window).localStorage.setItem('access_token', token)
}
