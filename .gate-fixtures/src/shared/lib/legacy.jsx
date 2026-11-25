// .jsx судит и ESLint: директива Biome в нём — тоже ошибка.
export function Legacy() {
  // biome-ignore lint/suspicious/noConsole: директива в .jsx
  console.log('legacy')
  return <p>legacy</p>
}
