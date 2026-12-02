// Отказ от перехода по истории роутер возвращает шагом `history.go(1)` — так возвращается только «Назад»: на «Вперёд»
// он увёл бы ещё дальше, а адрес разошёлся бы с экраном. Браузер в эту минуту уже на записи, куда шли; шаг роутера
// заменяем обратным пройденному — к записи index. Переход ссылкой браузер не сдвигает: подменять нечего.
export function keepEntry(index: number) {
  const { history } = window
  const state: unknown = history.state
  const at =
    typeof state === 'object' && state !== null && '__TSR_index' in state
      ? state.__TSR_index
      : undefined
  if (typeof at !== 'number' || at === index) return
  const restore = () => Reflect.deleteProperty(history, 'go')
  history.go = () => {
    restore()
    history.go(index - at)
  }
  // Свой шаг роутер делает в той же задаче, следом за отказом; позже подмены нет.
  setTimeout(restore)
}
