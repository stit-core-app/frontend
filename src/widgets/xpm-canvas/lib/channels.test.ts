import { CHANNEL_ICONS, channelChip, channelsOf, channelTitle } from './channels'

const chip = (id: string, name: string, more: { short?: string; icon?: string } = {}) =>
  channelChip({ id, name, ...more })

describe('слово и значок плашки канала', () => {
  it('у канала общего типа — слово и значок типа, по id или по имени', () => {
    expect(
      [
        chip('wa', 'WhatsApp клиники'),
        chip('tg', 'Чат в Telegram'),
        chip('max', 'Мессенджер'),
        chip('ig', 'Instagram сети'),
        chip('vk', 'Сообщество'),
        chip('avito', 'Объявления на Авито'),
        chip('m1', 'Встреча или созвон'),
        chip('c1', 'Звонок администратору'),
        chip('phone', 'Единый номер'),
        chip('s1', 'Подпись договора'),
        chip('p1', 'Бумажный бланк'),
        chip('t1', 'Таблица записи'),
        chip('d1', 'Папка на диске'),
        chip('crm', 'Учёт клиентов'),
        chip('site', 'Форма записи'),
        chip('n1', 'Соцсети'),
        chip('a1', 'Рекламный кабинет'),
      ].map(({ word, icon }) => `${word}/${icon}`),
    ).toEqual([
      'WhatsApp/whatsapp',
      'Telegram/telegram',
      'MAX/chat',
      'Instagram/social',
      'ВКонтакте/social',
      'Авито/ads',
      'Встреча/meet',
      'Телефон/phone',
      'Телефон/phone',
      'Подпись/sign',
      'Бумаги/paper',
      'Таблицы/table',
      'Диск/folder',
      'CRM/crm',
      'Сайт/web',
      'Соцсети/social',
      'Реклама/ads',
    ])
  })

  it('«Лично» целым словом — значок встречи, слово — имя канала; «безличный» и «личность» — не встреча', () => {
    expect(
      [
        chip('lichno', 'Лично'),
        chip('k1', 'Лично в клинике'),
        chip('b1', 'Безличное уведомление'),
        chip('l1', 'Личность клиента'),
      ].map(({ word, icon }) => `${word}/${icon}`),
    ).toEqual(['Лично/meet', 'Лично/meet', 'Безличное/other', 'Личность/other'])
  })

  it('у остальных узнанных — только значок, слово — первое слово имени', () => {
    expect(
      [
        chip('email', 'Почта лаборатории'),
        chip('sms', 'СМС-напоминание'),
        chip('courier', 'Курьер лаборатории'),
        chip('office', 'Регистратура клиники'),
        chip('app', 'Мобильное приложение'),
      ].map(({ word, icon }) => `${word}/${icon}`),
    ).toEqual([
      'Почта/mail',
      'СМС-напоминание/chat',
      'Курьер/truck',
      'Регистратура/door',
      'Мобильное/mobile',
    ])
  })

  it('не узнан — значок «другое»; слово длиннее 16 знаков — 15 знаков и многоточие', () => {
    expect(chip('k', 'Касса')).toEqual({ word: 'Касса', icon: 'door' })
    expect(chip('x', 'Лаборатория')).toEqual({ word: 'Лаборатория', icon: 'other' })
    expect(chip('x', 'Шестнадцатьзнак1 и ещё').word).toBe('Шестнадцатьзнак1')
    expect(chip('x', 'Семнадцатьзнаков1').word).toBe('Семнадцатьзнако…')
    expect(chip('maximum', 'Склад').icon).toBe('other')
  })

  it('слово и значок из файла главнее правила; неизвестный значок — по правилу', () => {
    expect(chip('tg', 'Telegram', { short: 'Бот', icon: 'app' })).toEqual({
      word: 'Бот',
      icon: 'app',
    })
    expect(chip('tg', 'Telegram', { icon: 'нет такого' }).icon).toBe('telegram')
    expect(chip('x', 'Склад', { short: '' }).word).toBe('Склад')
  })

  it('у каждого значка набора — свой рисунок', () => {
    const drawings = Object.values(CHANNEL_ICONS)

    expect(drawings).toHaveLength(19)
    expect(new Set(drawings).size).toBe(19)
  })
})

it('каналы узла — в его порядке; канала нет на карте — его id вместо имени', () => {
  const known = new Map([['mail', { id: 'mail', name: 'Почта', note: 'письмо' }]])

  expect(channelsOf(['нет', 'mail'], known)).toEqual([
    { id: 'нет', name: 'нет' },
    { id: 'mail', name: 'Почта', note: 'письмо' },
  ])
  expect(channelsOf(undefined, known)).toEqual([])
})

it('канал в подсказке — имя, а с пояснением — через тире', () => {
  expect(channelTitle({ id: 'mail', name: 'Почта', note: 'письмо' })).toBe('Почта — письмо')
  expect(channelTitle({ id: 'mail', name: 'Почта' })).toBe('Почта')
})
