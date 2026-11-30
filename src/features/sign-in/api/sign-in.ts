import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SessionSchema, sessionQueryKey } from '@/entities/session'
import { ApiError, apiClient } from '@/shared/api'
import type { SignInInput } from '../model/schema'

const REFUSALS: Record<number, string> = {
  401: 'Неверный логин или пароль',
  429: 'Слишком много попыток. Подождите и попробуйте ещё раз',
}

export function signInErrorText(error: Error): string {
  const refusal = error instanceof ApiError ? REFUSALS[error.status] : undefined
  return (
    refusal ??
    'Сервис кабинета не отвечает. Проверьте, что он запущен, или попросите агента запустить его'
  )
}

export function useSignInMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: SignInInput) =>
      SessionSchema.parse(await apiClient.post('/v1/auth/login', { body: input })),
    onSuccess: (session) => {
      qc.setQueryData(sessionQueryKey, session)
    },
  })
}
