import { type RefObject, useLayoutEffect, useState } from 'react'
import { useShellStore } from '../model/store'

// Левая панель меняет настоящую ширину: колонка едет, лист идёт за её краем каждый кадр. wide — куда панель идёт,
// laid — подписи пунктов ещё на месте: при сворачивании они уходят, когда ширина доехала. Без движения
// (reduced-motion, длительность 0) — сразу, до отрисовки.
export function useNavMotion(nav: RefObject<HTMLElement | null>) {
  const wide = useShellStore((state) => state.navWide)
  const [laid, setLaid] = useState(wide)
  const moving = laid !== wide

  useLayoutEffect(() => {
    const node = nav.current
    if (!moving) return
    const settle = () => setLaid(wide)
    if (!node || !(Number.parseFloat(getComputedStyle(node).transitionDuration) > 0)) {
      settle()
      return
    }
    // transitionend всплывает: цвет пункта панели — не конец её движения.
    const done = (event: TransitionEvent) => {
      if (event.target === node && event.propertyName === 'width') settle()
    }
    node.addEventListener('transitionend', done)
    node.addEventListener('transitioncancel', done)
    return () => {
      node.removeEventListener('transitionend', done)
      node.removeEventListener('transitioncancel', done)
    }
  }, [moving, wide, nav])

  return { wide, laid, moving }
}

export type NavMotion = ReturnType<typeof useNavMotion>
