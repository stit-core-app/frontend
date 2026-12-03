import { queryOptions } from '@tanstack/react-query'
import { GuideSchema } from '../model/guide'

// Статьи Базы знаний лежат в кабинете отдельным чанком: его грузит только лист Базы знаний. Когда скилл метода отдаст
// их через бэкенд (get-method-guide), здесь встанет запрос, а лист останется прежним.
export const guideQueryOptions = () =>
  queryOptions({
    queryKey: ['method-guide', 'xpm'],
    queryFn: async () => GuideSchema.parse((await import('../model/guide.json')).default),
    staleTime: Number.POSITIVE_INFINITY,
  })
