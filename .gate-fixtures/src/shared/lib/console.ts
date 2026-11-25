// console.log — ошибка; error, warn и info — законный вывод наблюдаемости.
export function report(error: unknown): void {
  console.log('debug', error)
  console.error(error)
  console.warn(error)
  console.info(error)
}
