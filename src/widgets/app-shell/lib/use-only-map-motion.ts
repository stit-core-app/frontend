import { type RefObject, useLayoutEffect, useRef } from 'react'
import { settleOnlyMap, useOnlyMapStep } from '@/shared/lib'

interface Parts {
  root: RefObject<HTMLElement | null>
  sheet: RefObject<HTMLElement | null>
}

// Длительность и кривая — из токена движения экрана, «280ms cubic-bezier(…)»; при «Уменьшить движение» — 0.
function motionOf(node: HTMLElement, token: string): { duration: number; easing: string } {
  const value = getComputedStyle(node).getPropertyValue(token).trim()
  const [time = '', ...curve] = value.split(/\s+/)
  const duration = Number.parseFloat(time) * (time.endsWith('ms') ? 1 : 1000)
  return { duration: Number.isFinite(duration) ? duration : 0, easing: curve.join(' ') || 'linear' }
}

// «Только карта»: лист раскрывается из своей клетки во всё окно и складывается обратно одним движением, шапка и
// разделы гаснут к его середине. Нажали посреди движения — оно идёт обратно с того же места. Без движения — сразу.
export function useOnlyMapMotion({ root, sheet }: Parts) {
  const step = useOnlyMapStep()
  const running = useRef<Animation[] | null>(null)

  useLayoutEffect(() => {
    const shell = root.current
    const node = sheet.current
    if (step !== 'in' && step !== 'out') {
      for (const animation of running.current ?? []) animation.cancel()
      running.current = null
      return
    }
    if (!shell || !node) {
      settleOnlyMap()
      return
    }
    const now = running.current
    if (now) {
      for (const animation of now) animation.reverse()
      return
    }
    const { duration, easing } = motionOf(
      shell,
      step === 'in' ? '--motion-transition-screenEnter' : '--motion-transition-screenExit',
    )
    if (duration <= 0) {
      settleOnlyMap()
      return
    }
    const header = shell.querySelector<HTMLElement>('[data-chrome] > header')
    const nav = shell.querySelector<HTMLElement>('[data-chrome] > nav')
    const top = header?.getBoundingClientRect().bottom ?? 0
    const left = nav?.getBoundingClientRect().right ?? 0
    const corner = getComputedStyle(shell).getPropertyValue('--radius-sheet').trim() || '0px'
    const cell = `inset(${top}px 0px 0px ${left}px round ${corner} 0px 0px 0px)`
    const full = 'inset(0px 0px 0px 0px round 0px 0px 0px 0px)'
    const open = step === 'in'
    const grow = node.animate(
      { clipPath: open ? [cell, full] : [full, cell] },
      { duration, easing, fill: 'forwards' },
    )
    const fade = [header, nav].flatMap((part) =>
      part
        ? [
            part.animate(
              { opacity: open ? [1, 0] : [0, 1] },
              { duration: duration / 2, delay: open ? 0 : duration / 2, easing, fill: 'both' },
            ),
          ]
        : [],
    )
    grow.onfinish = () => settleOnlyMap()
    running.current = [grow, ...fade]
  }, [step, root, sheet])

  useLayoutEffect(
    () => () => {
      for (const animation of running.current ?? []) animation.cancel()
    },
    [],
  )
}
