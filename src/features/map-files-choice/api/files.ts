import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { ChangeItemSchema } from '@/entities/change'
import { apiClient } from '@/shared/api'

// Пустые списки бэкенд отдаёт как null.
const list = <T extends z.core.$ZodType>(item: T) =>
  z
    .array(item)
    .nullable()
    .transform((items) => items ?? [])

// Отпечаток файла на диске: подтверждение идёт с файлами показа, и сервер сверяет, что диск тот же.
const FingerprintSchema = z.object({ name: z.string(), sha256: z.string() })
export type Fingerprint = z.infer<typeof FingerprintSchema>

// Показ загрузки из файлов: что можно сделать с файлами и чем они отличаются от кабинета. transfer — чем файл карты
// отличается от карты по журналу, losses — что пропадёт из кабинета.
const LoadPlanSchema = z.object({
  data: z.object({
    case: z.enum(['unchanged', 'load', 'overwrite', 'load-or-overwrite', 'diverged', 'missing']),
    files: list(FingerprintSchema),
    transfer: list(ChangeItemSchema),
    losses: list(ChangeItemSchema),
  }),
})
export type LoadPlan = z.infer<typeof LoadPlanSchema>['data']

// Показ перезаписи: файлы папки карты и что с каждым станет.
const OverwritePlanSchema = z.object({
  data: z.object({
    files: list(
      z.object({
        name: z.string(),
        sha256: z.string(),
        state: z.enum(['replace', 'create', 'same', 'keep']),
      }),
    ),
    replaced: list(z.string()),
    written: z.boolean(),
  }),
})
export type OverwritePlan = z.infer<typeof OverwritePlanSchema>['data']

// project — id проекта у API.
const mapPath = (project: string, map: string) =>
  `/projects/${encodeURIComponent(project)}/maps/${encodeURIComponent(map)}`

export const loadPlanQueryKey = (project: string, map: string) =>
  ['map-load-plan', project, map] as const

// Показ ничего не меняет: его берут запросом, как данные листа.
export const loadPlanQueryOptions = (project: string, map: string) =>
  queryOptions({
    queryKey: loadPlanQueryKey(project, map),
    queryFn: async ({ signal }): Promise<LoadPlan> =>
      LoadPlanSchema.parse(
        await apiClient.post(`${mapPath(project, map)}/load`, {
          body: { mode: 'preview' },
          signal,
        }),
      ).data,
  })

export const loadFiles = async (project: string, map: string, seen: readonly Fingerprint[]) =>
  LoadPlanSchema.parse(
    await apiClient.post(`${mapPath(project, map)}/load`, {
      body: { mode: 'confirm', seen_files: seen },
    }),
  ).data

export const previewOverwrite = async (project: string, map: string) =>
  OverwritePlanSchema.parse(
    await apiClient.post(`${mapPath(project, map)}/overwrite`, { body: { mode: 'preview' } }),
  ).data

export const overwriteFiles = async (project: string, map: string, plan: OverwritePlan) =>
  OverwritePlanSchema.parse(
    await apiClient.post(`${mapPath(project, map)}/overwrite`, {
      body: {
        mode: 'confirm',
        seen_files: plan.files.map(({ name, sha256 }) => ({ name, sha256 })),
      },
    }),
  ).data
