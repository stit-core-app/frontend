import { z } from 'zod'
import { apiClient } from '@/shared/api'
import type { NewMap } from '../model/form'

// Ответ — карточка новой карты, как в перечне карт: кабинету нужен её адрес.
const CreatedSchema = z.object({ data: z.looseObject({ map: z.string().min(1) }) })

// Новая карта: адрес из названия даёт бэкенд, первая правка журнала — карта целиком. Повтор с тем же request_id и тем
// же телом — та же карта: повтор после сбоя не заводит вторую.
export async function createMap(
  projectId: string,
  map: NewMap,
  requestId: string,
): Promise<string> {
  const response = await apiClient.post(`/projects/${encodeURIComponent(projectId)}/maps`, {
    body: { ...map, request_id: requestId },
  })
  return CreatedSchema.parse(response).data.map
}
