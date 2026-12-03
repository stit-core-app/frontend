// Ветки комментариев карт-примеров по «org/карта»: как в файле комментариев карты — вопросы агента и аналитика, ответ,
// решённая ветка и ветка у точки, которой на карте уже нет.
export interface SeedThread {
  id: number
  ref: string
  field?: string
  state: 'открыт' | 'решён'
  resolved?: { by: string; at: string }
  posts: { by: string; at: string; text: string }[]
}

export const COMMENT_SEEDS: Readonly<Record<string, readonly SeedThread[]>> = {
  'clinic/zapis-k-vrachu': [
    {
      id: 1,
      ref: 'xpm:point:zapis-k-vrachu/3',
      field: 'name',
      state: 'открыт',
      posts: [
        {
          by: 'агент',
          at: '2026-12-02T09:40:00+03:00',
          text: 'Дозвон — это точка или канал? В интервью пациент звонит, только когда запись на сайте не вышла',
        },
        {
          by: 'Аналитик',
          at: '2026-12-02T10:05:00+03:00',
          text: 'Точка: так её называет регистратура, канал — телефон',
        },
      ],
    },
    {
      id: 2,
      ref: 'xpm:point:zapis-k-vrachu/7.1',
      state: 'открыт',
      posts: [
        {
          by: 'агент',
          at: '2026-12-02T11:20:00+03:00',
          text: 'Что делает администратор, если пациент не ответил на напоминание?',
        },
      ],
    },
    {
      id: 3,
      ref: 'xpm:lane:zapis-k-vrachu/lab',
      state: 'решён',
      resolved: { by: 'Аналитик', at: '2026-12-02T12:30:00+03:00' },
      posts: [
        {
          by: 'Аналитик',
          at: '2026-12-02T12:00:00+03:00',
          text: 'Лаборатория своя или внешняя?',
        },
        { by: 'агент', at: '2026-12-02T12:10:00+03:00', text: 'Своя: так в материалах клиники' },
      ],
    },
    {
      id: 4,
      ref: 'xpm:point:zapis-k-vrachu/5.1',
      state: 'открыт',
      posts: [
        {
          by: 'агент',
          at: '2026-12-02T13:00:00+03:00',
          text: 'Перенос записи убрали с карты — он идёт отдельной картой?',
        },
      ],
    },
  ],
}
