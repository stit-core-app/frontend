import { z } from 'zod'
import type { Item } from '../handlers/journal'
import clinicMap from './clinic-map.json' with { type: 'json' }

// Значения — как в семенах, с тем же порядком полей: правку агента мок сверяет с картой по записи значения.
const Fields = z.record(z.string(), z.unknown())
const SeedSchema = z.object({ nodes: z.array(Fields), links: z.array(Fields) })
const ClaimSchema = z.looseObject({ claim: z.looseObject({ state: z.string() }) })

const seed = SeedSchema.parse(clinicMap)
const nodeOf = (id: string) => seed.nodes.find((node) => node.id === id) ?? {}
const listOf = (value: unknown) => z.array(z.unknown()).catch([]).parse(value)
const PLACE = 'xpm:point:zapis-k-vrachu'

const linked = listOf(nodeOf('3').refs)

// Что сделал агент правкой без ответа на «Записи к врачу» — по месту, которое она держит в описи карты (map.locked).
// Точку 3 он связал с работой клиента — формулировка связи — допущение; точку 13.1 добавил вместе с её линиями; у точки
// 10 предложил убрать идеи — удаление до ответа не действует, идеи на карте.
export const AGENT_ITEMS: ReadonlyMap<string, Item[]> = new Map([
  [
    `${PLACE}/3`,
    [
      {
        ref: `${PLACE}/3`,
        field: 'refs',
        op: 'изменение',
        before: linked.filter(
          (ref) => ClaimSchema.safeParse(ref).data?.claim.state !== 'допущение',
        ),
        after: linked,
      },
    ],
  ],
  [
    `${PLACE}/13.1`,
    [
      { ref: `${PLACE}/13.1`, op: 'добавление', after: nodeOf('13.1') },
      {
        ref: 'xpm:map:zapis-k-vrachu',
        field: 'links',
        op: 'изменение',
        before: seed.links.filter(({ from, to }) => from !== '13.1' && to !== '13.1'),
        after: seed.links,
      },
    ],
  ],
  [
    `${PLACE}/10`,
    [{ ref: `${PLACE}/10`, field: 'ideas', op: 'удаление', before: nodeOf('10').ideas }],
  ],
])
