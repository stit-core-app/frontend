// Масштаб на листе — тот, что на экране: MapView пишет его в стиль листа (--map-z) с каждым кадром плавного перехода,
// а масштаб окна (zoom) — уже конечный. Слой над листом идёт за листом: on зовётся сразу и на каждую смену стиля листа.
export function followZoom(
  paper: HTMLElement,
  zoom: number,
  on: (shown: number) => void,
): () => void {
  const read = () => {
    const now = Number(paper.style.getPropertyValue('--map-z'))
    on(now > 0 ? now : zoom)
  }
  read()
  const watch = new MutationObserver(read)
  watch.observe(paper, { attributeFilter: ['style'] })
  return () => watch.disconnect()
}
