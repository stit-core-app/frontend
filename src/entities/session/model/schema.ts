import { z } from 'zod/mini'

// Учётная запись вошедшего — как её отдают вход и users/me бэкенда. Почту судит бэкенд: он принимает и домен без
// точки, и кириллицу.
export const SessionSchema = z.object({
  id: z.string().check(z.minLength(1)),
  email: z.string().check(z.minLength(1)),
  name: z.string(),
})

export type Session = z.infer<typeof SessionSchema>

// Ответ бэкенда — в конверте data.
export const SessionResponseSchema = z.object({ data: SessionSchema })
