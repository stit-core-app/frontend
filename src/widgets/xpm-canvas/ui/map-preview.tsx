import { useLayoutEffect, useRef, useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { need } from '../lib/access'
import type { MapLayout } from '../lib/layout'
import { layoutKey, type PackedLayout, remembered, unpack } from '../lib/layout-memory'
import { loadFonts, measureTexts } from '../lib/measure'
import { buildModel } from '../lib/model'
import { drawPreview, previewWords } from '../lib/preview'
import { previewLayout } from '../lib/preview-queue'
import { MeasureLayer } from './measure-layer'
import './map-canvas.css'
import './map-preview.css'

// Раскладки миниатюр этой вкладки — по самой карте: та же карта снова в карточке — без замера и расчёта.
const drawn = new WeakMap<XpmMap, MapLayout>()

// Карта в миниатюре — первый вид общим видом, как карта откроется, неподвижно: рисунок на холсте. Тексты меряются так
// же, как в окне карты, поэтому и раскладка та же — из памяти вкладки или браузера, а нет её там — из воркера. Пока
// её нет — бумага карты. Миниатюра — картинка: ни фокуса, ни нажатий.
export function MapPreview({ map }: { map: XpmMap }) {
  const layer = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLCanvasElement>(null)
  const [laid, setLaid] = useState<{ map: XpmMap; layout: MapLayout } | null>(null)
  const layout = laid?.map === map ? laid.layout : (drawn.get(map) ?? null)

  useLayoutEffect(() => {
    if (drawn.has(map)) return
    let alive = true
    const model = buildModel(map)
    const put = (packed: PackedLayout) => {
      const next = unpack(packed, model)
      drawn.set(map, next)
      setLaid({ map, layout: next })
    }
    const lay = () => {
      if (!alive) return
      const sizes = measureTexts(need(layer.current))
      // Замер сам начал загрузку начертания: размеры — по запасному шрифту, мерить снова, когда оно загрузится.
      const fonts: FontFaceSet | undefined = document.fonts
      if (fonts?.status === 'loading') {
        void fonts.ready.then(lay)
        return
      }
      const request = {
        key: layoutKey(map, sizes, 'overview'),
        map,
        sizes,
        level: 'overview' as const,
      }
      const kept = remembered(request.key)
      if (kept) {
        put(kept)
        return
      }
      // Ответ прежней карты тоже ложится в память вкладки: на холст он не встанет — показ сверяет laid.map с картой.
      void previewLayout(request, () => alive).then((answer) => {
        if (answer && 'layout' in answer) put(answer.layout)
      })
    }
    // начертания текстов карты — до замера, как у окна карты
    const loading = loadFonts(need(layer.current))
    if (loading) void loading.then(lay)
    else lay()
    return () => {
      alive = false
    }
  }, [map])

  useLayoutEffect(() => {
    if (!layout) return
    const canvas = need(paper.current)
    const words = previewWords(buildModel(map))
    const draw = () => drawPreview(canvas, layout, words)
    draw()
    const sizes = new ResizeObserver(draw)
    sizes.observe(canvas)
    return () => sizes.disconnect()
  }, [layout, map])

  return (
    <div className="xpm-preview" aria-hidden="true">
      {layout === null && <MeasureLayer ref={layer} model={buildModel(map)} />}
      <canvas ref={paper} className="xpm-preview-paper" />
    </div>
  )
}
