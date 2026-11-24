import { NewTodoSchema, TodoSchema } from './schema'

describe('TodoSchema', () => {
  it('парсит валидный todo', () => {
    const todo = TodoSchema.parse({
      id: 'todo-1',
      title: 'Полить цветы',
      done: false,
      createdAt: '2024-01-01T00:00:00.000Z',
    })
    expect(todo.title).toBe('Полить цветы')
  })

  it('отклоняет не-ISO createdAt', () => {
    const result = TodoSchema.safeParse({
      id: 'todo-1',
      title: 'x',
      done: false,
      createdAt: 'вчера',
    })
    expect(result.success).toBe(false)
  })

  it('отклоняет пустой title', () => {
    const result = TodoSchema.safeParse({
      id: 'todo-1',
      title: '',
      done: false,
      createdAt: '2024-01-01T00:00:00.000Z',
    })
    expect(result.success).toBe(false)
  })
})

describe('NewTodoSchema', () => {
  it('трримит и принимает непустой title', () => {
    expect(NewTodoSchema.parse({ title: '  задача  ' })).toEqual({ title: 'задача' })
  })

  it('отклоняет title из одних пробелов', () => {
    expect(NewTodoSchema.safeParse({ title: '   ' }).success).toBe(false)
  })

  it('граница длины: 200 символов принимает, 201 отклоняет', () => {
    expect(NewTodoSchema.safeParse({ title: 'а'.repeat(200) }).success).toBe(true)
    expect(NewTodoSchema.safeParse({ title: 'а'.repeat(201) }).success).toBe(false)
  })

  it('пустой title — «Заголовок обязателен»', () => {
    expect(NewTodoSchema.safeParse({ title: '' }).error?.issues[0]?.message).toBe(
      'Заголовок обязателен',
    )
  })
})
