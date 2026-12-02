import { channelByRef, channelParts, channelStem, channelWords } from './block-channels'
import type { Channel } from './channels'

const MAIL: Channel = { id: 'mail', name: 'Почта', note: 'Письмо с результатом' }
const OFFICE: Channel = { id: 'office', name: 'Регистратура' }
const CHAT: Channel = { id: 'chat', name: 'Чат' }
const CLINIC_CHAT: Channel = { id: 'clinic', name: 'Чат клиники' }
const TG: Channel = { id: 'tg', name: 'Бот в Telegram' }
const TV: Channel = { id: 'tv', name: 'ТВ' }
const KNOWN = new Map(
  [MAIL, OFFICE, CHAT, CLINIC_CHAT, TG, TV].map((channel) => [channel.id, channel]),
)

// Текст кусками: слово канала — [слово→id].
const parts = (text: string, own: Channel[] = []) =>
  channelParts(text, channelWords(KNOWN.values(), own))
    .map(({ text: piece, channel }) => (channel ? `[${piece}→${channel.id}]` : piece))
    .join('')

describe('каналы в тексте пункта', () => {
  it('основа имени: строчными, у слова длиннее четырёх знаков — без последней гласной', () => {
    expect(channelStem(' Почта ')).toBe('почт')
    expect(channelStem('Регистратура')).toBe('регистратур')
    expect(channelStem('Сайт')).toBe('сайт')
    expect(channelStem('Чаты')).toBe('чаты')
    expect(channelStem('Телефон')).toBe('телефон')
  })

  it('слово канала — плашкой, как стоит в тексте: с начала слова и до его конца, без оглядки на регистр', () => {
    expect(parts('Позвонить в регистратуру и прислать по Почте')).toBe(
      'Позвонить в [регистратуру→office] и прислать по [Почте→mail]',
    )
    expect(parts('Непочтовые отправления')).toBe('Непочтовые отправления')
    expect(parts('Писать в чат клиники, а не в чат')).toBe(
      'Писать в [чат клиники→clinic], а не в [чат→chat]',
    )
  })

  it('короткие слова ищутся только у каналов точки, основа короче трёх знаков — нет', () => {
    expect(parts('Ответить в Telegram, показать по ТВ')).toBe('Ответить в Telegram, показать по ТВ')
    expect(parts('Ответить в Telegram, показать по ТВ', [TG, TV])).toBe(
      'Ответить в [Telegram→tg], показать по ТВ',
    )
  })

  it('без каналов текст — одним куском', () => {
    expect(channelParts('Позвонить', [])).toEqual([{ text: 'Позвонить', channel: null }])
  })

  it('канал пункта — по id или имени канала карты; не нашли — запись с большой буквы', () => {
    expect(channelByRef('mail', KNOWN)).toBe(MAIL)
    expect(channelByRef('регистратура', KNOWN)).toBe(OFFICE)
    expect(channelByRef('курьер', KNOWN)).toEqual({ id: 'курьер', name: 'Курьер' })
  })
})
