import { LoginSchema } from './schema'

describe('LoginSchema', () => {
  it('принимает email и пароль от 6 символов', () => {
    expect(LoginSchema.safeParse({ email: 'me@example.com', password: '123456' }).success).toBe(
      true,
    )
  })

  it('пароль из 5 символов — «Минимум 6 символов»', () => {
    const result = LoginSchema.safeParse({ email: 'me@example.com', password: '12345' })

    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['Минимум 6 символов'])
  })

  it.each(['', 'не-почта', 'a@', '@b.c'])('email %j — «Введи корректный email»', (email) => {
    const result = LoginSchema.safeParse({ email, password: '123456' })

    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['Введи корректный email'])
  })
})
