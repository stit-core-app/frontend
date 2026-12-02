import { need, nth } from '../lib/access'
import { half, labelMargin, UNIT } from '../lib/geometry'
import type { MapText } from '../lib/labels'
import type { MapLayout } from '../lib/layout'
import { type Model, nodeOf } from '../lib/model'
import type { MapSelection, Select } from '../model/selection'
import { MapLines } from './map-lines'
import { Sign } from './sign'
import {
  ChannelText,
  channelsDescription,
  DelayText,
  JointMark,
  LineText,
  NodeLabel,
  ZoneText,
} from './texts'
import './map-marks.css'

interface MapSheetProps {
  model: Model
  layout: MapLayout
  selected: MapSelection | null
  onSelect: Select
}

// Карта на 100 %: полосы дорожек, линии, подписи и узлы.
export function MapSheet({ model, layout, selected, onSelect }: MapSheetProps) {
  return (
    <>
      {layout.lanes.map(({ id, top, bottom }, index) => (
        <div
          key={id}
          className="xpm-band"
          style={{ top: top * UNIT, height: (bottom - top) * UNIT, background: laneTone(index) }}
        />
      ))}
      <MapLines layout={layout} />
      {layout.texts.map((text) => (
        <div
          key={`${text.kind} ${text.key}`}
          className="xpm-text"
          style={{ left: text.box[0] * UNIT, top: text.box[1] * UNIT }}
        >
          <TextContent text={text} model={model} />
        </div>
      ))}
      {layout.nodes.map((place) => (
        <NodeView
          key={place.node.id}
          place={place}
          model={model}
          pressed={selected?.kind === 'node' && selected.id === place.node.id}
          onSelect={onSelect}
        />
      ))}
    </>
  )
}

// Шесть тонов дорожек по кругу.
export const laneTone = (index: number) => `var(--map-lane-${(index % 6) + 1})`

function NodeView({
  place: { node, x, y, strip },
  model,
  pressed,
  onSelect,
}: {
  place: MapLayout['nodes'][number]
  model: Model
  pressed: boolean
  onSelect: Select
}) {
  const side = half(node)
  const size = 2 * side * UNIT
  return (
    <div
      className="xpm-node"
      data-node={node.id}
      style={{ left: (x - side) * UNIT, top: (y - side) * UNIT }}
    >
      <button
        type="button"
        className="xpm-sign"
        aria-label={`${node.name}, ${node.id}`}
        aria-description={channelsDescription(node, model)}
        aria-pressed={pressed}
        style={{ width: size, height: size }}
        onClick={() => onSelect({ kind: 'node', id: node.id })}
      >
        <Sign node={node} />
      </button>
      <div style={labelMargin(node, strip !== null)}>
        <NodeLabel node={node} model={model} strip={strip} />
      </div>
    </div>
  )
}

function TextContent({ text, model }: { text: MapText; model: Model }) {
  const { kind, key, width = 0 } = text
  const { channels } = model
  switch (kind) {
    case 'stage':
      return <span className="xpm-stage-name">{find(model.stages, key).name}</span>
    case 'row':
      return (
        <span className="xpm-row-name">
          {need(model.rows.find(({ lane, id }) => `${lane}/${id}` === key)).name}
        </span>
      )
    case 'corridor':
      return <span className="xpm-line-text">{find(model.corridors, key).note}</span>
    case 'joint':
      return <JointMark node={nodeOf(model, key)} model={model} />
    case 'zone':
      return <ZoneText zone={find(model.zones, key)} width={width} />
    case 'unknown':
      return <span className="xpm-unknown">?</span>
    case 'channel':
      return <ChannelText wire={nth(model.wires, Number(key))} channels={channels} />
    case 'delay':
      return <DelayText wire={nth(model.wires, Number(key))} />
    default:
      return <LineText wire={nth(model.wires, Number(key))} model={model} />
  }
}

const find = <T extends { id: string }>(list: readonly T[], id: string) =>
  need(list.find((item) => item.id === id))
