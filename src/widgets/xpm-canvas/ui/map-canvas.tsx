import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ChangeDraft, ChangeResult } from '@/entities/change'
import type { XpmMap } from '@/entities/xpm-map'
import {
  ChannelFilter,
  filterView,
  hasFilter,
  type MapChannel,
  useChannelFilter,
} from '@/features/channel-filter'
import type { NewNode, ZoneSpan } from '@/features/xpm-add-element'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { need } from '../lib/access'
import { type FoldTurn, foldPlan } from '../lib/aim'
import { CHANNEL_ICONS, channelChip } from '../lib/channels'
import { Fold, viewMoves } from '../lib/fold'
import { type Size, UNIT } from '../lib/geometry'
import { isDetailsKey } from '../lib/keys'
import type { Level, MapLayout } from '../lib/layout'
import { loadedJob, loadJob } from '../lib/layout-fallback'
import type { LayoutAnswer } from '../lib/layout-job'
import { layoutKey, type PackedLayout, remembered, unpack } from '../lib/layout-memory'
import { LayoutRunner, layoutStore, layoutWorker, reckon } from '../lib/layout-runner'
import { loadFonts, measureTexts } from '../lib/measure'
import { buildModel, type Model } from '../lib/model'
import type { MapSelection, Select } from '../model/selection'
import { momentSlice } from '../model/slice'
import { stageMarks } from '../model/stages'
import { useStartHint } from '../model/start-hint'
import { CorridorHits } from './corridor-hits'
import { LaneColumn } from './lane-column'
import { LaneTags } from './lane-tags'
import { useMapAdding } from './map-adding'
import { NodeCards } from './map-card'
import { type IslandMode, IslandToggle, type IslandTool } from './map-island'
import { NearSign } from './map-near'
import type { SignNotice } from './map-notice'
import { type MapPick, type MapPlace, useMapPicking } from './map-picking'
import { MapSheet } from './map-sheet'
import { MapWindow } from './map-window'
import { MeasureLayer } from './measure-layer'
import { StartHint } from './start-hint'
import { zoneSpot } from './zone-spot'
import './map-canvas.css'

interface MapCanvasProps {
  name: string
  // Адрес карты: знаки на холсте несут адреса своих элементов.
  slug: string
  // Проект и карта: по ним вкладка помнит выбор фильтра по каналам. Нет — адрес карты.
  place?: string | undefined
  map: XpmMap
  selected: MapSelection | null
  onSelect: Select
  // Островок от страницы: группа правки карты, кнопки сведений — виды панели справа — и строка режима.
  edit?: ReactNode
  tools?: readonly IslandTool[] | undefined
  mode?: IslandMode | null | undefined
  // Запись нового узла: его номер или null, если правку не записали. Нет — «Добавить» нет.
  onAdd?: ((node: NewNode) => Promise<string | null>) | undefined
  // Запись барьера, этапа, серой зоны и коридора из «Добавить»: итог правки или null.
  onRecord?: ((draft: ChangeDraft) => Promise<ChangeResult | null>) | undefined
  // Сообщение у знака нового узла, правку которого не записали.
  notice?: SignNotice | null | undefined
  // «Соединить» и «Перенести» у знака и «Изменить участок» у серой зоны: что выбирают на карте; правку пишет страница.
  pick?: MapPick | null | undefined
  onConnect?: ((from: string, to: string) => void) | undefined
  onMove?: ((node: string, place: MapPlace) => void) | undefined
  onSpan?: ((zone: string, span: ZoneSpan) => void) | undefined
  onPickCancel?: (() => void) | undefined
  // Кнопки у выбранного узла и его меню — правой кнопкой мыши, Shift+F10 и клавишей меню: что в них, решает страница.
  near?: ReactNode
  onSignMenu?: ((id: string) => void) | undefined
  // Открытые ветки комментариев у знаков: число на отметке над знаком, нажатие ведёт к ветке. Без них отметок нет.
  talks?: ReadonlyMap<string, number> | undefined
  onTalk?: ((id: string) => void) | undefined
  // Картинка карты в «Файлах» открывается с подробностями, как прежде, и без подсказки у начала карты.
  withDetails?: boolean | undefined
  // Табличка с легендой под последней дорожкой; width — ширина карты этого вида, px на 100 %.
  foot?: ((width: number) => ReactNode) | undefined
}

const DETAILS = (
  <>
    <path d="M4 15h16" />
    <path d="M4 5a1 1 0 0 1 1 -1h14a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1z" />
    <path d="M4 20h12" />
  </>
)

// Холст карты: тексты меряет браузер, по их размерам строится раскладка. Что выбрано, решает страница.
export function MapCanvas({
  name,
  slug,
  place,
  map,
  selected,
  onSelect,
  edit,
  tools,
  mode,
  onAdd,
  onRecord,
  notice,
  pick,
  onConnect,
  onMove,
  onSpan,
  onPickCancel,
  near,
  onSignMenu,
  talks,
  onTalk,
  withDetails = false,
  foot,
}: MapCanvasProps) {
  const root = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  // Размеры текстов обоих видов: по ним смена вида раскладывает карту сразу, без нового замера.
  const sizes = useRef<ReadonlyMap<string, Size> | null>(null)
  // Каждый вход на карту — общий вид от её начала, с подсказкой у начала: подробности включает человек.
  const entry = !withDetails
  const [level, setLevel] = useState<Level>(entry ? 'overview' : 'details')
  const hintClosed = useStartHint((state) => state.closed)
  const hinted = entry && !hintClosed && map.nodes.length > 0
  const [laid, setLaid] = useState<Laid | null>(null)
  const add = useMapAdding({
    map,
    slug,
    model: laid?.model ?? null,
    layout: laid?.layout ?? null,
    selected,
    onSelect,
    onAdd,
    onRecord,
    notice,
    sheet: root,
  })
  const picking = useMapPicking({
    map,
    model: laid?.model ?? null,
    layout: laid?.layout ?? null,
    pick,
    onConnect,
    onMove,
    onSpan,
    onCancel: onPickCancel,
    sheet: root,
  })
  // В режиме правки кнопок у знака и его меню нет: строка режима говорит, что выбрать.
  const calm = add.mode === null && picking.mode === null

  // Знак ушёл с карты вместе с фокусом — удалили его или правку отменили: фокус на остановку Tab карты, а не на страницу.
  const ids = useRef<ReadonlySet<string>>(new Set())
  useLayoutEffect(() => {
    const now = new Set(laid?.layout?.nodes.map(({ node }) => node.id))
    const gone = [...ids.current].some((id) => !now.has(id))
    ids.current = now
    const active = document.activeElement
    if (!gone || (active !== null && active !== document.body && active.isConnected)) return
    const signs = [...(root.current?.querySelectorAll<HTMLElement>('.xpm-sign') ?? [])]
    const stop = signs.find((sign) => sign.tabIndex === 0)
    stop?.focus()
  }, [laid])

  const filter = useChannelFilter(place ?? slug, map)
  // Место плашки фильтра в ряду полосы этапов.
  const [room, setRoom] = useState(0)
  // Раскладку считает воркер холста; пока он считает, на экране прежняя раскладка, а до первой — «Карта
  // открывается». Ответ на запрос, после которого был новый, не нужен. Без воркера — запасной путь в потоке экрана.
  // smooth — смена вида: раскладка другого вида встаёт плавно (lib/fold), когда готова, если движение вида не
  // сокращено.
  const runner = useRef<LayoutRunner | null>(null)
  const asked = useRef(0)
  const [fold] = useState(() => new Fold())
  const [turn, setTurn] = useState<FoldTurn | null>(null)
  const show = (
    source: XpmMap,
    measured: ReadonlyMap<string, Size>,
    view: Level,
    smooth = false,
  ) => {
    asked.current += 1
    const turn = asked.current
    const model = buildModel(source)
    const request = {
      key: layoutKey(source, measured, view),
      map: source,
      sizes: measured,
      level: view,
    }
    const put = (next: Laid) => {
      const moves = smooth && next.layout !== null && viewMoves()
      // смена вида: окно ведёт вид к месту и масштабу другого вида
      const was = laid?.layout
      const turned =
        smooth && was && next.layout
          ? {
              plan: foldPlan(was, next.layout, moves),
              chosen: selected?.kind === 'node' ? selected.id : null,
            }
          : null
      if (!moves) {
        setLaid(next)
        setTurn(turned)
        return
      }
      // тень снимается с прежнего вида, и новый встаёт в том же кадре
      fold.start(need(root.current))
      flushSync(() => {
        setLaid(next)
        setTurn(turned)
      })
    }
    const kept = remembered(request.key)
    if (kept) {
      put(laidOf(source, model, kept))
      return
    }
    if (typeof Worker === 'undefined') {
      const job = loadedJob()
      if (job) put(answered(source, model, job(request)))
      else void loadJob().then((load) => put(answered(source, model, load(request))))
      return
    }
    runner.current ??= new LayoutRunner(layoutWorker)
    const background = runner.current
    void reckon(background, layoutStore, request, () => turn === asked.current).then((answer) => {
      if (answer === null || turn !== asked.current) return
      put(answered(source, model, answer))
      if (!('layout' in answer)) return
      // Другой вид — заранее: смена вида возьмёт его из памяти.
      const otherView: Level = view === 'details' ? 'overview' : 'details'
      const next = { ...request, level: otherView, key: layoutKey(source, measured, otherView) }
      if (!remembered(next.key)) {
        void reckon(background, layoutStore, next, () => turn === asked.current)
      }
    })
  }
  useEffect(() => () => runner.current?.stop(), [])
  useEffect(() => () => fold.stop(), [fold])

  const lay = useEffectEvent((source: XpmMap, measured: ReadonlyMap<string, Size>) => {
    sizes.current = measured
    show(source, measured, level)
  })

  useLayoutEffect(() => {
    const texts = need(layer.current)
    let last = ''
    // Тексты меряются на своём шрифте: его начертания грузятся до замера, а если замер сам начал загрузку, размеры по
    // запасному шрифту в раскладку не идут — замер повторяется, когда шрифт загрузится. До того — «Карта
    // открывается», и раскладка на открытие одна. Текст стал крупнее — размеры другие, и карта раскладывается заново.
    let ready = false
    let alive = true
    function update() {
      if (!ready) return
      const measured = measureTexts(texts)
      const fonts: FontFaceSet | undefined = document.fonts
      if (fonts?.status === 'loading') {
        ready = false
        void fonts.ready.then(wake)
        return
      }
      const print = JSON.stringify([...measured])
      if (print === last) return
      last = print
      lay(map, measured)
    }
    function wake() {
      ready = true
      if (alive) update()
    }
    const loading = loadFonts(texts)
    if (loading) void loading.then(wake)
    else wake()
    // Первое уведомление наблюдателя — о размерах, которые замер уже взял.
    let primed = false
    const observer = new ResizeObserver(() => {
      if (primed) update()
      primed = true
    })
    for (const text of texts.children) observer.observe(text)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [map])

  // Раскладка не удалась — «Повторить» раскладывает заново с теми же размерами.
  const retry = () => {
    if (sizes.current) show(map, sizes.current, level)
  }

  const flip = () => {
    const next = level === 'details' ? 'overview' : 'details'
    setLevel(next)
    if (sizes.current) show(map, sizes.current, next, true)
  }

  // Клавиши «Подробностей» слушает весь холст: и окно карты, и островок.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!isDetailsKey(event, need(root.current))) return
    event.preventDefault()
    if (!event.repeat) flip()
  })
  useEffect(() => {
    const off = new AbortController()
    need(root.current).addEventListener('keydown', (event) => onKey(event), { signal: off.signal })
    return () => off.abort()
  }, [])

  // Смена вида без плавного переезда — сразу: на её кадр переезд знаков и линий выключен, и стили с новыми местами
  // считаются без него. Правка карты в том же виде переезжает плавно.
  const shown = laid?.layout?.level ?? null
  const last = useRef<Level | null>(null)
  useLayoutEffect(() => {
    const was = last.current
    last.current = shown
    if (was === null || shown === null || was === shown) return
    const sheet = need(root.current)
    if (sheet.dataset.fold !== undefined) {
      fold.settle(sheet)
      return
    }
    sheet.dataset.instant = ''
    sheet.getBoundingClientRect()
    delete sheet.dataset.instant
  }, [shown, fold])

  // В режиме правки фильтр не действует: нужны все знаки.
  const editing = Boolean(add.mode ?? mode)
  const counts = filterView(map, filter.choices, selected?.kind === 'node' ? selected.id : null)
  const filtered = counts.on && !editing ? counts : null
  return (
    <div ref={root} className="xpm-map" data-flt={filtered ? 'quiet' : undefined}>
      <MeasureLayer ref={layer} model={buildModel(map)} />
      {laid?.layout && (
        <MapWindow
          name={name}
          width={laid.layout.width * UNIT}
          height={laid.layout.height * UNIT}
          lanes={
            entry
              ? laid.layout.lanes.map(({ top, bottom }) => ({
                  top: top * UNIT,
                  bottom: bottom * UNIT,
                }))
              : undefined
          }
          hint={hinted && <StartHint />}
          foot={foot?.(laid.layout.width * UNIT)}
          edit={
            add.menu ? (
              <>
                {add.menu}
                {edit}
              </>
            ) : (
              edit
            )
          }
          tools={tools}
          details={
            <IslandToggle
              label={t('karta.dvizhenie-po-karte.details-switch.label')}
              hint={t('karta.dvizhenie-po-karte.details-switch.tooltip')}
              keys="Control+Q Alt+Q"
              icon={DETAILS}
              pressed={level === 'details'}
              onToggle={flip}
            />
          }
          mode={add.mode ?? picking.mode ?? mode}
          stages={stageMarks(laid.layout, laid.model.stages)}
          bandRoom={room}
          beside={
            <>
              <LaneTags
                lanes={laid.model.lanes}
                places={laid.layout.lanes}
                selected={selected}
                onSelect={onSelect}
              />
              <NodeCards
                model={laid.model}
                on={laid.layout.level === 'overview' && !(add.mode ?? mode)}
                chosen={selected?.kind === 'node' ? selected.id : null}
              />
            </>
          }
          slice={
            selected?.kind === 'node' && !(add.mode ?? mode)
              ? momentSlice(
                  map,
                  laid.layout,
                  stageMarks(laid.layout, laid.model.stages),
                  selected.id,
                )
              : null
          }
          spot={
            selected?.kind === 'zone' && !(add.mode ?? mode)
              ? zoneSpot(map, laid.layout, selected.id)
              : null
          }
          aim={selected?.kind === 'node' ? selected.id : null}
          turn={turn}
          onClear={() => onSelect(null)}
          onLine={(id) => onSelect({ kind: 'link', id })}
        >
          <MapSheet
            slug={slug}
            model={laid.model}
            layout={laid.layout}
            selected={selected}
            editing={Boolean(add.mode ?? mode)}
            onSelect={picking.select ?? onSelect}
            onMenu={calm ? onSignMenu : undefined}
            filter={filtered}
            talks={talks}
            onTalk={onTalk}
          />
          <CorridorHits map={map} layout={laid.layout} selected={selected} onSelect={onSelect} />
          <LaneColumn
            lanes={laid.model.lanes}
            places={laid.layout.lanes}
            selected={selected}
            onSelect={picking.select ?? onSelect}
            brief={laid.layout.level === 'overview'}
          />
          {add.layers}
          {picking.layers}
          {near && calm && selected?.kind === 'node' && (
            <NearSign layout={laid.layout} node={selected.id}>
              {near}
            </NearSign>
          )}
        </MapWindow>
      )}
      {laid?.layout && hasFilter(map) && (
        <ChannelFilter
          map={map}
          choices={filter.choices}
          view={counts}
          look={plateLook}
          quiet={editing}
          onChange={filter.choose}
          frameOf={() => need(root.current).querySelector<HTMLElement>('.xpm-window')}
          onRoom={setRoom}
        />
      )}
      {laid === null && (
        <p role="status" className="xpm-message">
          {t('karta.holst.loading-initial.status')}
        </p>
      )}
      {laid?.message && (
        <p role="status" className="xpm-message">
          {laid.message}
          {laid.layout === null && (
            <Button variant="tertiary" onClick={retry}>
              {t('karta.holst.retry.action')}
            </Button>
          )}
        </p>
      )}
    </div>
  )
}

// Плашка канала в окне фильтра — та же, что под именами узлов.
function plateLook(channel: MapChannel) {
  const { word, icon } = channelChip(channel)
  return { word, icon: CHANNEL_ICONS[icon] }
}

// Разложенная карта: раскладка и модель всегда от одной карты. message — почему на холсте чего-то нет.
interface Laid {
  model: Model
  layout: MapLayout | null
  message: string
}

function laidOf(map: XpmMap, model: Model, layout: PackedLayout): Laid {
  const message = map.nodes.length === 0 ? t('karta.holst.empty-first-run.empty') : ''
  return { model, layout: unpack(layout, model), message }
}

// Посчитанная раскладка. Что она ослабила, чтобы карта легла, — для разработчика и агента; человеку на холсте сказать
// нечего.
function answered(map: XpmMap, model: Model, answer: LayoutAnswer): Laid {
  if ('layout' in answer) {
    const { journal } = answer.layout
    if (journal.length > 0) console.warn('Раскладка ослабила правила:', journal)
    return laidOf(map, model, answer.layout)
  }
  // Сбой, которого раскладка не ждала: человеку — причина словами реестра, разработчику — сама ошибка.
  console.error('Раскладка не удалась:', answer.error)
  const reason = t('karta.holst.reason-layout-failed.label')
  return { model, layout: null, message: t('karta.holst.error-load.inline-message', { reason }) }
}
