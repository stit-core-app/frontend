import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { motionOf, subscribeOnlyMap, useOnlyMapStep } from '@/shared/lib'
import { useSidePanelShow } from '@/shared/ui/side-panel'
import { need } from '../lib/access'
import type { FoldTurn } from '../lib/aim'
import { UNIT } from '../lib/geometry'
import { TAG } from '../lib/role-tags'
import { type LaneBands, MapView, type Room } from '../lib/view'
import { FIELD_X, FIELD_Y, VIEW_PAD, ZOOM_START } from '../lib/zoom'
import type { MomentSlice } from '../model/slice'
import type { StageMarks } from '../model/stages'
import { nudge } from '../model/zone-spot'
import { type IslandMode, type IslandTool, MapIsland } from './map-island'
import { SliceLayer } from './slice-layer'
import { StageBand } from './stage-band'
import { HINT_GAP } from './start-hint'
import { WindowCover } from './window-cover'
import { type MapSpot, SPOT_CAP, ZoneSpotLayer } from './zone-spot'

interface MapWindowProps {
  name: string
  // Размер карты в пикселях на 100 %.
  width: number
  height: number
  // Полосы дорожек, px на 100 %: по ним первый вид ставит начало карты.
  lanes?: LaneBands | undefined
  // Подсказка у начала карты: на листе над её левым верхним углом.
  hint?: ReactNode
  // Табличка с легендой: на листе под последней дорожкой, масштабируется с картой.
  foot?: ReactNode
  edit?: ReactNode
  tools?: readonly IslandTool[] | undefined
  details?: ReactNode
  mode?: IslandMode | null | undefined
  // Этапы карты — для полосы этапов у верха окна.
  stages?: StageMarks | undefined
  // Место справа в ряду полосы этапов, занятое плашкой фильтра.
  bandRoom?: number | undefined
  // Слой окна рядом с листом, над полосой этапов: ярлычки дорожек.
  beside?: ReactNode
  // Срез момента у выбранного знака.
  slice?: MomentSlice | null | undefined
  // Место выбранной зоны: рамка и ярлык.
  spot?: MapSpot | null | undefined
  // Выбранный знак: панель справа его не закрывает, карта отъезжает влево.
  aim?: string | null | undefined
  // Смена вида: вид идёт к месту и масштабу другого вида вместе с переездом карты.
  turn?: FoldTurn | null | undefined
  onClear: () => void
  onLine: (id: string) => void
  children: ReactNode
}

// Поле до края видимой части, когда знак или место выходит в неё.
const MARGIN = 24
// Табличка с легендой стоит под последней дорожкой через 0,9 d — кегль имён дорожек.
const FOOT_GAP = 0.9 * UNIT

// Окно карты: прокрутка, перетаскивание, масштаб и островок. Обработчики указателя, колеса и клавиш вешает
// MapView: колесо с Ctrl отменяет масштаб страницы, а пассивный обработчик React этого не может.
// Открытая панель справа ужимает окно, когда доехала; первый показ и смена панели — сразу. Уходит панель — окно сразу
// во всю ширину, уходящая копия едет поверх карты. Справа у листа запас на ширину панели: при любом окне прокрутка
// та же, и карта не прыгает.
export function MapWindow({
  name,
  width,
  height,
  lanes,
  hint,
  foot,
  edit,
  tools,
  details,
  mode,
  stages,
  bandRoom,
  slice,
  spot,
  aim,
  beside,
  turn,
  onClear,
  onLine,
  children,
}: MapWindowProps) {
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const sizer = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<MapView>(null)
  const [zoom, setZoom] = useState<number>(ZOOM_START)
  const clear = useEffectEvent(onClear)
  const pick = useEffectEvent(onLine)
  const { cover, still } = useSidePanelShow()
  const open = cover > 0
  const [shrunk, setShrunk] = useState(false)
  if (shrunk && !open) setShrunk(false)
  const side = open && (still || shrunk) ? cover : 0
  // Сколько закрывает панель, пока окно не ужалось: слоям окна и виду видна только часть левее неё.
  const covered = cover - side
  // Ширина последней панели — запас справа у листа, пока окно шире.
  const [full, setFull] = useState(0)
  if (open && cover !== full) setFull(cover)

  useLayoutEffect(() => {
    const opened = new MapView(
      {
        root: need(root.current),
        frame: need(frame.current),
        sizer: need(sizer.current),
        stage: need(stage.current),
      },
      {
        onZoom: setZoom,
        onClear: () => clear(),
        onLine: (id) => pick(id),
        room: () => roomOf(need(root.current), need(frame.current)),
      },
    )
    view.current = opened
    return () => opened.close()
  }, [])

  const footBox = useRef<HTMLDivElement>(null)
  // Высота таблички с легендой, px листа на 100 %: масштаб карты замер не меняет.
  const [footHeight, setFootHeight] = useState(0)
  const footTop = height + FOOT_GAP
  // Лист — дорожки и табличка с легендой под ними: прокрутка и «Вся карта» берут его целиком. Первый вид, полоса
  // этапов и срез момента считаются по дорожкам.
  const sheet = foot ? footTop + footHeight : height

  // полосы дорожек нужны только первому показу
  const bands = useEffectEvent(() => lanes ?? [])
  useLayoutEffect(() => {
    need(view.current).resize(width, sheet, bands())
  }, [width, sheet])

  const footed = Boolean(foot)
  useLayoutEffect(() => {
    if (!footed) return
    const box = need(footBox.current)
    const observer = new ResizeObserver(() => setFootHeight(box.offsetHeight))
    observer.observe(box)
    return () => observer.disconnect()
  }, [footed])

  // после размера карты другого вида: смена вида считается от него
  useLayoutEffect(() => {
    if (turn) need(view.current).fold(turn.plan, turn.chosen)
  }, [turn])

  useLayoutEffect(() => {
    need(view.current).cover(covered)
  }, [covered])

  useLayoutEffect(() => {
    const node = need(root.current)
    node.style.setProperty('--side', `${side}px`)
    node.style.setProperty('--side-room', `${full - side}px`)
  }, [side, full])

  useEffect(() => {
    if (!open || still) return
    const { duration } = motionOf(document.documentElement, '--motion-transition-panelEnter')
    const timer = window.setTimeout(() => setShrunk(true), duration)
    return () => window.clearTimeout(timer)
  }, [open, still])

  // Знак выбрали при открытой панели или панель открылась у выбранного — он выходит из-под неё, если закрыт.
  const reveal = useEffectEvent((id: string) => {
    const node = need(frame.current)
    const sign = [...node.querySelectorAll<HTMLElement>('[data-node]')].find(
      (element) => element.dataset.node === id,
    )
    if (!sign) return
    const box = sign.getBoundingClientRect()
    const { left, top } = node.getBoundingClientRect()
    const seen = [left, top, left + node.clientWidth - covered, top + node.clientHeight] as const
    const [dx] = nudge(seen, [box.left, box.top, box.right, box.bottom], MARGIN)
    if (dx >= 1) need(view.current).bring(dx, 0)
  })
  const target = open && aim ? aim : ''
  useLayoutEffect(() => {
    if (target) reveal(target)
  }, [target])

  // Выбрали зону, а её не видно целиком с ярлыком, — карта едет к ней ровно на недостающее, масштаб прежний. Снова —
  // когда панель справа закрыла часть окна, но не от смены масштаба. Здесь, а не в слое места: на первом показе вид
  // ставится после эффектов вложенных слоёв.
  const place = useEffectEvent((box: readonly number[], under: number) => {
    const node = need(frame.current)
    const seen = [
      node.scrollLeft,
      node.scrollTop,
      node.scrollLeft + node.clientWidth - under,
      node.scrollTop + node.clientHeight,
    ] as const
    const [left = 0, top = 0, right = 0, bottom = 0] = box.map((value) => value * UNIT * zoom)
    const area = [
      FIELD_X + left,
      FIELD_Y + top - SPOT_CAP,
      FIELD_X + right,
      FIELD_Y + bottom,
    ] as const
    const [dx, dy] = nudge(seen, area, MARGIN)
    if (dx !== 0 || dy !== 0) need(view.current).bring(dx, dy)
  })
  const zone = spot?.box
  useLayoutEffect(() => {
    if (zone) place(zone, covered)
  }, [zone, covered])

  // «Только карта» ставит лист во всё окно и возвращает обратно: начало окна сдвигается, прокрутка — на ту же
  // величину, и карта стоит на месте; островок отступает на тот же сдвиг и тоже стоит. Где окно было, слушатель
  // запоминает до новой раскладки.
  const step = useOnlyMapStep()
  const before = useRef<{ x: number; y: number } | null>(null)
  const shift = useRef(0)
  useLayoutEffect(
    () =>
      subscribeOnlyMap(() => {
        const { left, top } = need(frame.current).getBoundingClientRect()
        before.current ??= { x: left, y: top }
      }),
    [],
  )
  useLayoutEffect(() => {
    const was = before.current
    before.current = null
    // Раскладка меняется на входе и в конце выхода, в остальных шагах лист на месте.
    if (!was || (step !== 'in' && step !== 'off')) return
    const node = need(frame.current)
    const { left, top } = node.getBoundingClientRect()
    node.scrollLeft += left - was.x
    node.scrollTop += top - was.y
    shift.current += was.x - left
    need(root.current).style.setProperty('--window-shift', `${shift.current}px`)
  }, [step])

  useLayoutEffect(() => {
    need(view.current).mode(Boolean(mode))
  }, [mode])

  return (
    <div ref={root}>
      <section
        ref={frame}
        className="xpm-window"
        aria-roledescription="карта процесса"
        aria-label={name}
        tabIndex={-1}
        // подсказки карты — в её видимой части, левее панели
        data-tip-room=""
        data-tip-room-right={cover}
      >
        <div ref={sizer} className="xpm-sizer">
          <div
            ref={stage}
            className="xpm-stage"
            style={{ left: FIELD_X, top: FIELD_Y, width, height }}
          >
            <WindowCover value={covered}>{children}</WindowCover>
            {foot && (
              <div ref={footBox} className="xpm-foot" style={{ top: footTop }}>
                {foot}
              </div>
            )}
          </div>
          {hint}
        </div>
        {stages && (
          <StageBand
            marks={stages}
            zoom={zoom}
            frame={frame}
            sheet={stage}
            cover={covered}
            width={width}
            height={height}
            marked={slice?.stage}
            taken={bandRoom}
          />
        )}
        {slice && (
          <SliceLayer
            slice={slice}
            zoom={zoom}
            frame={frame}
            sheet={stage}
            cover={covered}
            width={width}
            height={height}
          />
        )}
        {spot && (
          <ZoneSpotLayer
            spot={spot}
            zoom={zoom}
            sheet={stage}
            width={width}
            height={height}
            onClose={onClear}
          />
        )}
        {beside}
      </section>
      <MapIsland
        zoom={zoom}
        cover={cover}
        edit={edit}
        info={tools}
        details={details}
        mode={mode}
        onWhole={() => need(view.current).whole()}
      />
    </div>
  )
}

// Что поверх карты у краёв окна: у низа — островок и просвет над ним; слева — ярлычки дорожек, кегль имени дорожки и
// ширина столбца имён на 100 %; над картой — подсказка у её начала с просветом.
function roomOf(root: HTMLElement, frame: HTMLElement): Room {
  const hint = frame.querySelector<HTMLElement>('.xpm-start-hint')
  const island = need(root.querySelector('[role="toolbar"]')).getBoundingClientRect()
  const low = frame.getBoundingClientRect().bottom - island.top + TAG.free
  const name = frame.querySelector<HTMLElement>('.xpm-lane .xpm-role')
  const tags = [...frame.querySelectorAll<HTMLElement>('.xpm-lane-tag')].map(
    (tag) => tag.offsetWidth,
  )
  return {
    low: Math.max(low, VIEW_PAD),
    above: hint ? hint.offsetHeight + HINT_GAP : 0,
    tags: name
      ? {
          w: Math.max(0, ...tags),
          px: Number.parseFloat(getComputedStyle(name).fontSize),
          col: need(name.closest<HTMLElement>('.xpm-lane')).offsetWidth,
        }
      : { w: 0, px: 0, col: 0 },
  }
}
