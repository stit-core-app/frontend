import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { apiClient } from '@/shared/api'

// Подпись — имя учётной записи кабинета. Запись сверяется с версией учётной записи, ответ несёт новую.
const SignatureSchema = z.object({
  data: z.object({ id: z.string().min(1), name: z.string(), version: z.number().int() }),
})

export type Signature = z.infer<typeof SignatureSchema>['data']

export const signatureQueryOptions = queryOptions({
  queryKey: ['signature'],
  queryFn: async ({ signal }): Promise<Signature> =>
    SignatureSchema.parse(await apiClient.get('/users/me', { signal })).data,
})

export const saveSignature = async ({ id, version }: Signature, name: string) =>
  SignatureSchema.parse(
    await apiClient.patch(`/users/${encodeURIComponent(id)}`, { body: { name, version } }),
  ).data
