import { z } from 'zod'

// Статус карты — из схемы слоя; «только чтение» — не статус, а доступ: так открыты встроенные карты приложения.
export const ProjectMapSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(['draft', 'stable']),
  readOnly: z.boolean(),
})

export type ProjectMap = z.infer<typeof ProjectMapSchema>

export const ProjectSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  maps: z.array(ProjectMapSchema),
})

export type Project = z.infer<typeof ProjectSchema>
