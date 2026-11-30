import { SignInSchema } from './schema'

const messages = (input: unknown) =>
  SignInSchema.safeParse(input).error?.issues.map(({ path, message }) => [path[0], message])

describe('SignInSchema', () => {
  it('принимает пару и убирает пробелы вокруг логина, а пароль оставляет как есть', () => {
    expect(SignInSchema.parse({ login: ' analitik ', password: ' p ' })).toEqual({
      login: 'analitik',
      password: ' p ',
    })
  })

  it('пустые поля — ошибка у каждого; логин из одних пробелов — тоже пустой', () => {
    expect(messages({ login: '  ', password: '' })).toEqual([
      ['login', 'Введите логин'],
      ['password', 'Введите пароль'],
    ])
  })

  it('одного символа хватает: правила пароля судит сервер', () => {
    expect(messages({ login: 'a', password: 'p' })).toBeUndefined()
  })
})
