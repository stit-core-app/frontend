import { ApiError } from '@/shared/api'
import { signInErrorText } from './sign-in'

const UNAVAILABLE =
  'Сервис кабинета не отвечает. Проверьте, что он запущен, или попросите агента запустить его'

describe('signInErrorText', () => {
  it.each([
    [401, 'Неверная почта или пароль'],
    [429, 'Слишком много попыток. Подождите и попробуйте ещё раз'],
    [500, UNAVAILABLE],
  ])('ответ %i — «%s»', (status, text) => {
    expect(signInErrorText(new ApiError(status, '/api/v1/auth/login'))).toBe(text)
  })

  it('нет связи — сервис не отвечает, без текста ошибки браузера', () => {
    expect(signInErrorText(new TypeError('Failed to fetch'))).toBe(UNAVAILABLE)
  })
})
