// Смена вида — как в демо: узлы, дорожки и их полосы переезжают на места другой раскладки за FOLD мс по кривой
// cubic in-out (переходы CSS, стили — map-canvas.css по data-fold листа). Что было только в прежнем виде —
// подробности, линии и подписи — тенью гаснет за первые 34 % времени; линии, подписи и подробности нового вида
// проявляются за последние 34 %.
export const FOLD = 280

// Кривая переезда — cubic in-out: по доле времени — доля пути.
export function foldEase(time: number): number {
  const share = Math.min(1, Math.max(0, time))
  return share < 0.5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2
}

// Движение вида не сокращено: токен движения вида ДС длиннее нуля. Он 0 мс, когда посетитель выбрал сокращённое
// движение или так велит система; без стилей ДС токена нет — и движения нет.
export const viewMoves = () =>
  Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--motion-transition-mapView'),
  ) > 0

// Что из листа не идёт в тень: полосы дорожек и табличка с легендой переезжают сами, контурам и полосам нажатия линий
// тень не нужна.
const UNSHADED = ['xpm-ghost', 'xpm-band', 'xpm-foot', 'xpm-paths', 'xpm-hits']

// Тень прежнего вида — копия листа в .xpm-ghost; узлы и дорожки в ней видны только подробностями (map-canvas.css).
// У копий нет id и адресов: ни знак, ни узел, ни ссылку по ним не найти.
function shade(ghost: HTMLElement) {
  const copies = [...(ghost.parentElement?.children ?? [])]
    .filter((child) => !UNSHADED.some((name) => child.classList.contains(name)))
    .map((child) => child.cloneNode(true))
    .filter((copy): copy is Element => copy instanceof Element)
  for (const copy of copies) {
    for (const element of [copy, ...copy.querySelectorAll('[id], [data-node], [data-ref]')]) {
      element.removeAttribute('id')
      element.removeAttribute('data-node')
      element.removeAttribute('data-ref')
    }
  }
  ghost.replaceChildren(...copies)
}

// Смена вида в окне карты. start — до показа другого вида: прежний вид уходит в тень, лист получает data-fold.
// settle — сразу после показа: через время переезда data-fold снимается, тень убирается. Повтор посреди пути
// разворачивает узлы с того же места — так переход CSS разворачивается сам, и обратный путь у него короче: во
// столько раз, сколько пути пройдено. Проявление нового вида укорачивается так же, тени у повтора нет.
export class Fold {
  #timer: ReturnType<typeof setTimeout> | undefined
  #began = 0
  // Доля полного времени, которую идёт текущий переезд, — как у обратного перехода CSS.
  #factor = 1

  start(sheet: HTMLElement) {
    clearTimeout(this.#timer)
    const ghost = sheet.querySelector<HTMLElement>('.xpm-ghost')
    if (sheet.dataset.fold === undefined) {
      this.#factor = 1
      if (ghost) shade(ghost)
      sheet.dataset.fold = 'a'
    } else {
      const share = (performance.now() - this.#began) / (FOLD * this.#factor)
      this.#factor = foldEase(share) * this.#factor + 1 - this.#factor
      ghost?.replaceChildren()
      // другое значение — другое имя анимации проявления: она начинается заново
      sheet.dataset.fold = sheet.dataset.fold === 'a' ? 'b' : 'a'
    }
    sheet.style.setProperty('--fold-time', `${this.#span()}ms`)
  }

  settle(sheet: HTMLElement) {
    clearTimeout(this.#timer)
    this.#began = performance.now()
    this.#timer = setTimeout(() => {
      delete sheet.dataset.fold
      sheet.style.removeProperty('--fold-time')
      sheet.querySelector('.xpm-ghost')?.replaceChildren()
    }, this.#span())
  }

  // Время текущего переезда, целые мс.
  #span() {
    return Math.round(FOLD * this.#factor)
  }

  stop() {
    clearTimeout(this.#timer)
  }
}
