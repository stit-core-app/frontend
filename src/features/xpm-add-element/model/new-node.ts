import { z } from 'zod'
import type { ChangeDraft, ChangeResult } from '@/entities/change'
import { elementRef, type XpmNode } from '@/entities/xpm-map'

export type NewKind = XpmNode['type']

// Новый узел: вид, дорожка, столбец и имя. Номер узлу выдаёт сервер.
export interface NewNode {
  type: NewKind
  lane: string
  at: number
  name: string
}

export const newNodeDraft = (map: string, node: NewNode): ChangeDraft => ({
  action: 'add',
  target: { ref: elementRef(map, node.type) },
  value: node,
})

const AddedSchema = z.object({ after: z.object({ id: z.string().min(1) }) })

// Номер нового узла — из ответа сервера; правка не записана — номера нет.
export function addedNodeId(result: ChangeResult | null): string | null {
  return AddedSchema.safeParse(result?.items[0]).data?.after.id ?? null
}
