import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SessionResponseSchema, sessionQueryKey } from '@/entities/session'
import { ApiError, apiClient } from '@/shared/api'
import { t } from '@/shared/i18n'
import type { SignInInput } from '../model/schema'

// Отказ по паре и за частые попытки — свои тексты; остальное, и нет связи тоже, — сервис не отвечает.
export function signInErrorText(error: Error): string {
  if (error instanceof ApiError && error.status === 401) {
    return t('app.vhod.wrong-credentials.inline-message')
  }
  if (error instanceof ApiError && error.status === 429) {
    return t('app.vhod.too-many-attempts.inline-message')
  }
  return t('app.shell.service-unavailable.banner')
}

export function useSignInMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: SignInInput) =>
      SessionResponseSchema.parse(await apiClient.post('/auth/login', { body: input })).data,
    onSuccess: (session) => {
      qc.setQueryData(sessionQueryKey, session)
    },
  })
}
