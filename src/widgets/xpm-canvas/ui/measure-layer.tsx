import type { ComponentProps, ReactNode, Ref } from 'react'
import { nth } from '../lib/access'
import { type Model, nodeOf } from '../lib/model'
import { STRIP_WIDTHS, sizeKey, ZONE_WIDTHS } from '../lib/sizes'
import { LaneCell } from './lane-column'
import {
  ChannelText,
  DelayText,
  hasAnswers,
  JointMark,
  LineText,
  NodeLabel,
  Question,
  ZoneText,
} from './texts'

// Все тексты карты на 100 %, скрыто, в обоих видах: по их размерам строится раскладка, а рисует лист те же
// компоненты. Смена вида не ждёт замера.
export function MeasureLayer({ model, ref }: { model: Model; ref: Ref<HTMLDivElement> }) {
  const { channels, channelInfo, wires } = model
  const nodes = model.placed.map((id) => nodeOf(model, id))
  const book = { channels, channelInfo }
  return (
    <div ref={ref} className="xpm-measure" aria-hidden="true" inert>
      {nodes.map((node) => (
        <MeasuredLabel
          key={node.id}
          size={sizeKey.label(node.id)}
          node={node}
          {...book}
          strip={null}
        />
      ))}
      {nodes.map((node) => (
        <MeasuredLabel
          key={node.id}
          size={sizeKey.brief(node.id)}
          node={node}
          {...book}
          strip={null}
          brief
        />
      ))}
      {model.strip.map((id) => (
        <MeasuredLabel
          key={id}
          size={sizeKey.brief(id)}
          node={nodeOf(model, id)}
          {...book}
          strip={nth(STRIP_WIDTHS, -1)}
          brief
        />
      ))}
      {model.strip.flatMap((id) =>
        STRIP_WIDTHS.map((width) => (
          <MeasuredLabel
            key={`${id} ${width}`}
            size={sizeKey.strip(id, width)}
            node={nodeOf(model, id)}
            {...book}
            strip={width}
          />
        )),
      )}
      {nodes.filter(hasAnswers).map((node) => (
        <Measured key={node.id} size={sizeKey.question(node.id)}>
          <Question node={node} />
        </Measured>
      ))}
      {nodes
        .filter(({ type }) => type === 'point')
        .map((node) => (
          <Measured key={node.id} size={sizeKey.joint(node.id)}>
            <JointMark node={node} model={model} />
          </Measured>
        ))}
      {wires
        .filter(({ label }) => label)
        .map((wire) => (
          <Measured key={wire.n} size={sizeKey.line(wire.n)}>
            <LineText wire={wire} model={model} />
          </Measured>
        ))}
      {wires
        .filter(({ channel }) => channel)
        .map((wire) => (
          <Measured key={wire.n} size={sizeKey.channel(wire.n)}>
            <ChannelText wire={wire} channels={channels} />
          </Measured>
        ))}
      {wires
        .filter(({ delay }) => delay)
        .flatMap((wire) => [
          <Measured key={`${wire.n}`} size={sizeKey.delay(wire.n)}>
            <DelayText wire={wire} />
          </Measured>,
          <Measured key={`${wire.n} brief`} size={sizeKey.wait(wire.n)}>
            <DelayText wire={wire} brief />
          </Measured>,
        ])}
      {model.stages.map(({ id, name }) => (
        <Measured key={id} size={sizeKey.stage(id)}>
          <span className="xpm-stage-name">{name}</span>
        </Measured>
      ))}
      {model.rows.map(({ lane, id, name }) => (
        <Measured key={`${lane}/${id}`} size={sizeKey.row(lane, id)}>
          <span className="xpm-row-name">{name}</span>
        </Measured>
      ))}
      {model.lanes.flatMap((lane) => [
        <Measured key={lane.id} size={sizeKey.lane(lane.id)}>
          <LaneCell lane={lane} brief={false} />
        </Measured>,
        <Measured key={`${lane.id} brief`} size={sizeKey.laneBrief(lane.id)}>
          <LaneCell lane={lane} brief />
        </Measured>,
      ])}
      {model.corridors.map(({ id, note }) => (
        <Measured key={id} size={sizeKey.corridor(id)}>
          <span className="xpm-line-text">{note}</span>
        </Measured>
      ))}
      {model.zones.flatMap((zone) =>
        ZONE_WIDTHS.map((width) => (
          <Measured key={`${zone.id} ${width}`} size={sizeKey.zone(zone.id, width)}>
            <ZoneText zone={zone} width={width} />
          </Measured>
        )),
      )}
      {model.zones.map((zone) => (
        <Measured key={zone.id} size={sizeKey.zoneName(zone.id)}>
          <ZoneText zone={zone} width={nth(ZONE_WIDTHS, 0)} brief />
        </Measured>
      ))}
      <Measured size={sizeKey.unknown}>
        <span className="xpm-unknown">?</span>
      </Measured>
    </div>
  )
}

const Measured = ({ size, children }: { size: string; children: ReactNode }) => (
  <div data-size={size}>{children}</div>
)

// Подпись узла в замере — своим компонентом с узкими пропсами: после правки компилятор отдаёт прежнюю разметку подписей
// неизменённых узлов, и React их не перерисовывает. Пропсы — поимённо: остаток пропсов — новый объект на каждый рендер,
// и кеш компилятора по нему не срабатывал бы.
function MeasuredLabel({
  size,
  node,
  channels,
  channelInfo,
  strip,
  brief = false,
}: { size: string } & Omit<ComponentProps<typeof NodeLabel>, 'marks' | 'spare'>) {
  return (
    <Measured size={size}>
      <NodeLabel
        node={node}
        channels={channels}
        channelInfo={channelInfo}
        strip={strip}
        brief={brief}
        spare
      />
    </Measured>
  )
}
