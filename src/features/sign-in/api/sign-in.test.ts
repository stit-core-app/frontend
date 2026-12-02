import { ApiError } from '@/shared/api'
import { signInErrorText } from './sign-in'

const UNAVAILABLE =
  'Сервис кабинета не отвечает. Проверьте, что он запущен, или попросите агента запустить его'

describe('signInErrorText', () => {
  it.each([
    [401, 'Почта или пароль не подошли. Проверьте раскладку и Caps Lock'],
    [429, 'Слишком много попыток входа. Подождите немного и войдите снова'],
    [500, UNAVAILABLE],
  ])('ответ %i — «%s»', (status, text) => {
    expect(signInErrorText(new ApiError(status, '/api/auth/login'))).toBe(text)
  })

  it('нет связи — сервис не отвечает, без текста ошибки браузера', () => {
    expect(signInErrorText(new TypeError('Failed to fetch'))).toBe(UNAVAILABLE)
  })
})
