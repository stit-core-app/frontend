import { SignInSchema } from './schema'

const messages = (input: unknown) =>
  SignInSchema.safeParse(input).error?.issues.map(({ path, message }) => [path[0], message])

describe('SignInSchema', () => {
  it('принимает пару и убирает пробелы вокруг почты, а пароль оставляет как есть', () => {
    expect(SignInSchema.parse({ email: ' me@example.com ', password: ' p ' })).toEqual({
      email: 'me@example.com',
      password: ' p ',
    })
  })

  it('пустые поля — по одной ошибке у каждого; почта из одних пробелов — тоже пустая', () => {
    expect(messages({ email: '  ', password: '' })).toEqual([
      ['email', 'Введите почту'],
      ['password', 'Введите пароль'],
    ])
  })

  it.each(['me', 'me@', '@example.com', 'me @example.com', 'me@exam ple.com', 'a@b@c'])(
    'почта %j — «Введите почту полностью»',
    (email) => {
      expect(messages({ email, password: 'p' })).toEqual([
        ['email', 'Введите почту полностью, например name@example.com'],
      ])
    },
  )

  it.each(['a@b', 'admin@localhost', 'аналитик@клиника.рф', "o'neil+map@mail.example.com"])(
    'почту %j принимает: её примет и бэкенд; правила пароля судит сервер',
    (email) => {
      expect(messages({ email, password: 'p' })).toBeUndefined()
    },
  )
})
