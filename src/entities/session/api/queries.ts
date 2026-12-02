import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiClient } from '@/shared/api'
import { type Session, SessionResponseSchema } from '../model/schema'

export const sessionQueryKey = ['session'] as const

export const sessionQueryOptions = queryOptions({
  queryKey: sessionQueryKey,
  queryFn: async (): Promise<Session | null> => {
    try {
      return SessionResponseSchema.parse(await apiClient.get('/users/me')).data
    } catch (error) {
      // 401 приходит, когда и обновить вход не вышло: человек не вошёл.
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  },
  staleTime: 60_000,
})

export function useLogoutMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await apiClient.post('/auth/logout')
    },
    onSuccess: () => {
      qc.setQueryData(sessionQueryKey, null)
      void qc.invalidateQueries()
    },
  })
}
