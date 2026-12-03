import { useLayoutEffect, useRef } from 'react'
import { t } from '@/shared/i18n'
import { useSidePanelCover } from '@/shared/ui/side-panel'
import { need, nth } from '../lib/access'
import { UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'
import { type Rect, roleTags, stickyTop, TAG, type TagLane } from '../lib/role-tags'
import type { MapSelection, Select } from '../model/selection'
import { Icon } from './icon'
import { laneTone } from './map-sheet'
import './lane-tags.css'

interface LaneTagsProps {
  lanes: Model['lanes']
  // Места дорожек в раскладке: другая раскладка — другие места ярлычков.
  places: MapLayout['lanes']
  selected: MapSelection | null
  onSelect: Select
}

const rect = (element: Element): Rect => {
  const { left, top, right, bottom } = element.getBoundingClientRect()
  return { l: left, t: top, r: right, b: bottom }
}

const px = (value: number) => `${Math.round(value * 100) / 100}px`

// Ярлычки дорожек: имя дорожки в столбце имён не прочитать — оно ушло за край окна или мельче 10 px, — и у левого
// края окна стоит ярлычок с её именем; нажатие — как на имя. Слой — в окне рядом с листом, во всё его содержимое:
// ярлычок держит у края position: sticky. Что видно и где — правило roleTags по тому, что на экране, после
// прокрутки, масштаба (и в его плавном переходе), полосы этапов, панели справа и новой раскладки; места ставит
// скрипт, без перерисовки React. Полосы дорожек — по раскладке, а не по ячейкам столбца: при смене вида ячейки ещё
// едут, а ярлычки сразу встают к новым местам.
export function LaneTags({ lanes, places, selected, onSelect }: LaneTagsProps) {
  const layer = useRef<HTMLDivElement>(null)
  const cover = useSidePanelCover()

  useLayoutEffect(() => {
    const own = need(layer.current)
    const frame = need(own.closest<HTMLElement>('.xpm-window'))
    const sheet = need(frame.querySelector<HTMLElement>('.xpm-stage'))
    const place = () => {
      const win = rect(frame)
      const band = frame.querySelector('.xpm-stages[data-on] .xpm-stage-band')
      const above = band ? band.getBoundingClientRect().height : 0
      const left = win.l + frame.clientLeft
      const top = win.t + frame.clientTop
      const view = {
        l: left,
        t: top + above,
        r: left + Math.max(0, frame.clientWidth - cover),
        b: top + frame.clientHeight,
      }
      const map = rect(sheet)
      const zoom = sheet.offsetWidth > 0 ? (map.r - map.l) / sheet.offsetWidth : 1
      const boxes = [...own.querySelectorAll<HTMLElement>('.xpm-tag-lane')]
      const tags = boxes.map((box) => need(box.querySelector<HTMLElement>('.xpm-lane-tag')))
      const names = [...sheet.querySelectorAll<HTMLElement>('.xpm-lane .xpm-role')]
      const seen: TagLane[] = places.slice(0, tags.length).map((place, index) => {
        const tag = nth(tags, index)
        const lane = {
          l: map.l,
          t: map.t + place.top * UNIT * zoom,
          r: map.r,
          b: map.t + place.bottom * UNIT * zoom,
        }
        const name = names[index]
        return {
          lane,
          w: tag.offsetWidth,
          h: tag.offsetHeight,
          // имя — в ячейке у верха полосы: место в ячейке от раскладки не зависит
          name: name
            ? {
                l: lane.l + name.offsetLeft * zoom,
                t: lane.t + name.offsetTop * zoom,
                r: lane.l + (name.offsetLeft + name.offsetWidth) * zoom,
                b: lane.t + (name.offsetTop + name.offsetHeight) * zoom,
                px: Number.parseFloat(getComputedStyle(name).fontSize) * zoom,
              }
            : null,
        }
      })
      const island = frame.parentElement?.querySelector('[role="toolbar"]')
      const from = { x: left - frame.scrollLeft, y: top - frame.scrollTop }
      own.style.setProperty('--tag-top', px(above + TAG.gap))
      roleTags(seen, view, island ? [rect(island)] : []).forEach((to, index) => {
        const { lane, w, h } = nth(seen, index)
        const box = nth(boxes, index)
        const tag = nth(tags, index)
        box.style.left = px(lane.l - w - from.x)
        box.style.top = px(lane.t - from.y)
        box.style.width = px(lane.r - lane.l + w)
        box.style.height = px(lane.b - lane.t)
        const dy = to.y - stickyTop(lane, view, h)
        tag.style.transform = to.on && Math.abs(dy) > 0.05 ? `translateY(${px(dy)})` : ''
        tag.toggleAttribute('data-on', to.on)
        // у начала дорожки ярлычок снаружи: скруглён слева
        if (to.x > view.l) tag.dataset.side = 'out'
        else delete tag.dataset.side
        // гаснет ярлычок в фокусе — фокус уходит на карту
        if (!to.on && document.activeElement === tag) frame.focus({ preventScroll: true })
      })
    }
    place()
    const off = new AbortController()
    frame.addEventListener('scroll', place, { passive: true, signal: off.signal })
    window.addEventListener('resize', place, { signal: off.signal })
    const watch = new MutationObserver(place)
    watch.observe(sheet, { attributeFilter: ['style'] })
    const stages = frame.querySelector('.xpm-stages')
    if (stages) watch.observe(stages, { attributeFilter: ['data-on'] })
    return () => {
      off.abort()
      watch.disconnect()
    }
  }, [places, cover])

  return (
    <div ref={layer} className="xpm-tags" aria-hidden="true">
      {lanes.map(({ id, name, form }, index) => {
        const pressed = selected?.kind === 'lane' && selected.id === id
        return (
          <div key={id} className="xpm-tag-lane">
            <div className="xpm-tag-hold">
              <button
                type="button"
                className="xpm-lane-tag"
                // в порядке Tab — имя дорожки в столбце имён, ярлычок — только для указателя
                tabIndex={-1}
                aria-pressed={pressed}
                data-tip={pressed ? undefined : t('karta.karta-processa.area-lane.tooltip')}
                style={{ background: laneTone(index) }}
                onClick={() => onSelect({ kind: 'lane', id })}
              >
                <Icon form={form} size={16} />
                {name}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
