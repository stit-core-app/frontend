import { t } from '@/shared/i18n'
import type { XpmMap } from '../model/schema'
import {
  type BlockItem,
  blockGroups,
  GROUP_LABEL,
  type MapElement,
  PROPERTY_LABEL,
  propertiesOf,
} from './element'
import { zoneKind, zoneLanes } from './zone'

// Отрывок поля — не длиннее CUT знаков; у строки результата до LINES полей с отрывком, остальные — подписями.
const CUT = 96
const LINES = 2

export type SearchSign = 'point' | 'event' | 'trigger' | 'lane' | 'link' | 'zone' | 'blank'

export interface SearchPart {
  text: string
  hit: boolean
}

export interface SearchRow {
  key: string
  target: { kind: 'node' | 'lane' | 'link' | 'zone'; id: string }
  sign: SearchSign
  name: SearchPart[]
  hits: { label: string; parts: SearchPart[] }[]
  more: string[]
}

interface Field {
  label: string
  text: string
}

interface Entry {
  key: string
  target: SearchRow['target']
  sign: SearchSign
  name: string
  // По имени ищут знаки и дорожки; линию называют её концы — её находят по полям.
  named: boolean
  number: string
  fields: Field[]
}

type Span = [number, number]

const norm = (text: string) => text.toLowerCase().replaceAll('ё', 'е')
// В номере латинские c и t — те же, что русские.
const numeral = (text: string) => norm(text).replaceAll('c', 'с').replaceAll('t', 'т')

// Слова запроса без знаков по краям; одна буква не ищется, слово с цифрой — номер.
export function searchWords(query: string): string[] {
  const words = norm(query)
    .split(/\s+/u)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
  return [...new Set(words.filter((word) => word.length > 1 || /\d/u.test(word)))]
}

// Слово с цифрой находит номер с начала, а у «С5» хватает и «5».
function numberAt(number: string, word: string): boolean {
  if (number === '' || !/\d/u.test(word)) return false
  const own = numeral(number)
  const asked = numeral(word)
  const digit = own.search(/\d/u)
  return own.startsWith(asked) || (digit > 0 && own.indexOf(asked, digit) === digit)
}

// Совпадения слов в тексте; наложенные — одним куском.
function marksOf(text: string, words: readonly string[]): Span[] {
  const low = norm(text)
  const spans: Span[] = []
  for (const word of words) {
    for (let at = low.indexOf(word); at >= 0; at = low.indexOf(word, at + word.length)) {
      spans.push([at, at + word.length])
    }
  }
  spans.sort((a, b) => a[0] - b[0])
  const merged: Span[] = []
  for (const span of spans) {
    const last = merged.at(-1)
    if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1])
    else merged.push([span[0], span[1]])
  }
  return merged
}

// Отрывок длинного текста: первое совпадение — у его начала, края — между словами.
function cutOf(text: string, marks: readonly Span[]): Span {
  const first = marks[0]
  if (text.length <= CUT || !first) return [0, text.length]
  const start = first[0] < CUT / 3 ? 0 : text.lastIndexOf(' ', first[0] - CUT / 4) + 1
  const end = start + CUT
  if (end >= text.length) return [start, text.length]
  const space = text.lastIndexOf(' ', end)
  return [start, space > first[1] ? space : Math.max(end, first[1])]
}

function partsOf(text: string, marks: readonly Span[], [from, to]: Span): SearchPart[] {
  const parts: SearchPart[] = []
  const add = (piece: string, hit: boolean) => {
    if (piece) parts.push({ text: piece, hit })
  }
  let at = from
  if (from > 0) add('… ', false)
  for (const [start, end] of marks) {
    const a = Math.max(start, at)
    const b = Math.min(end, to)
    if (b <= a) continue
    add(text.slice(at, a), false)
    add(text.slice(a, b), true)
    at = b
  }
  add(text.slice(at, to), false)
  if (to < text.length) add(' …', false)
  return parts
}

// Концы линии — в её имени, а не в полях: иначе линии нашлись бы по имени каждого узла.
const UNSEARCHED = new Set(['link-from', 'link-to'])

const said = ({ text, channel }: BlockItem) => (channel ? `${channel}: ${text}` : text)

// Заполненные поля элемента, как в его панели: подраздел блока, таблица решений, свойства.
function fieldsOf(element: MapElement, map: XpmMap): Field[] {
  const fields: Field[] = []
  const add = (label: string, text: string) => {
    if (text) fields.push({ label, text })
  }
  if ('node' in element) {
    for (const group of blockGroups(element.node, map)) {
      if (group.key === 'table') {
        const label = t(GROUP_LABEL.table)
        const { columns, rows } = group.table
        for (const row of rows) {
          add(
            label,
            row.map((cell, at) => (columns[at] ? `${columns[at]}: ${cell}` : cell)).join(', '),
          )
        }
      } else if (group.key === 'barriers') {
        const label = t(GROUP_LABEL.barriers)
        for (const barrier of group.barriers) {
          add(label, barrier.text)
          for (const remedy of barrier.remedies) add(label, said(remedy))
        }
      } else {
        const label = group.key === 'own' ? group.title : t(GROUP_LABEL[group.key])
        for (const item of group.items) add(label, said(item))
      }
    }
  }
  for (const { key, value } of propertiesOf(element, map)) {
    if (value !== true && !UNSEARCHED.has(key)) add(t(PROPERTY_LABEL[key]), value)
  }
  return fields
}

// Всё, в чём ищут, по ходу карты: дорожки, знаки, нарисованные линии — у обоих концов есть узлы, — и зоны: их имя — вид,
// поля — что неясно и дорожки.
function entriesOf(map: XpmMap): Entry[] {
  const nameOf = (id: string) => map.nodes.find((node) => node.id === id)?.name ?? id
  const lanes = map.lanes.map(
    (lane, index): Entry => ({
      key: `lane-${lane.id}`,
      target: { kind: 'lane', id: lane.id },
      sign: 'lane',
      name: lane.name,
      named: true,
      number: '',
      fields: fieldsOf({ kind: 'lane', lane, index }, map),
    }),
  )
  const nodes = map.nodes.map(
    (node): Entry => ({
      key: `${node.type}-${node.id}`,
      target: { kind: 'node', id: node.id },
      sign: node.type,
      name: node.name,
      named: true,
      number: node.id,
      fields: fieldsOf(
        { kind: node.type, node, lane: map.lanes.find((lane) => lane.id === node.lane) },
        map,
      ),
    }),
  )
  const drawn = (id: string) => map.nodes.some((node) => node.id === id)
  const links = (map.links ?? [])
    .filter((link) => drawn(link.from) && drawn(link.to))
    .map((link): Entry => {
      const id = `${link.from}>${link.to}`
      return {
        key: `link-${id}`,
        target: { kind: 'link', id },
        sign: 'link',
        name: `${nameOf(link.from)} → ${nameOf(link.to)}`,
        named: false,
        number: '',
        fields: fieldsOf({ kind: 'link', link }, map),
      }
    })
  const zones = (map.zones ?? []).map((zone): Entry => {
    const kind = zoneKind(zone)
    return {
      key: `zone-${zone.id}`,
      target: { kind: 'zone', id: zone.id },
      sign: kind,
      name: t('karta.element.kind.caption', { kind }),
      named: true,
      number: '',
      fields: [
        ...(zone.note ? [{ label: t('karta.pravka-karty.zone-note.label'), text: zone.note }] : []),
        ...zoneLanes(zone, map).map(({ name }) => ({
          label: t('karta.pravka-karty.zone-lanes.label'),
          text: name,
        })),
      ],
    }
  })
  return [...lanes, ...nodes, ...links, ...zones]
}

// Элемент подходит, когда каждое слово есть в его имени, номере или поле. Поля с большим числом слов — первыми, у
// подписи — одно поле.
function matchOf(entry: Entry, words: readonly string[]): SearchRow | null {
  const low = entry.named ? norm(entry.name) : ''
  const lows = entry.fields.map((field) => norm(field.text))
  const found = (word: string) =>
    low.includes(word) || numberAt(entry.number, word) || lows.some((text) => text.includes(word))
  if (!words.every(found)) return null
  const hits = entry.fields
    .map((field, at) => ({ field, count: words.filter((word) => lows[at]?.includes(word)).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
  const shown: Field[] = []
  const more: string[] = []
  for (const { field } of hits) {
    if (shown.some((item) => item.label === field.label)) continue
    if (shown.length < LINES) shown.push(field)
    else if (!more.includes(field.label)) more.push(field.label)
  }
  const nameMarks = entry.named ? marksOf(entry.name, words) : []
  return {
    key: entry.key,
    target: entry.target,
    sign: entry.sign,
    name: partsOf(entry.name, nameMarks, [0, entry.name.length]),
    hits: shown.map(({ label, text }) => {
      const marks = marksOf(text, words)
      return { label, parts: partsOf(text, marks, cutOf(text, marks)) }
    }),
    more,
  }
}

// Строки поиска по карте; null — запрос пустой или из одной буквы: искать нечего.
export function searchMap(map: XpmMap, query: string): SearchRow[] | null {
  const words = searchWords(query)
  if (words.length === 0) return null
  return entriesOf(map).flatMap((entry) => matchOf(entry, words) ?? [])
}
