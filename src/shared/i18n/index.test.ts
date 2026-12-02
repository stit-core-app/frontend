import { DEFAULT_LOCALE, i18n, initI18n, SUPPORTED_LOCALES, t } from './index'

describe('i18n', () => {
  beforeAll(() => initI18n())

  it('локаль одна — ru, initI18n её активирует', () => {
    expect(SUPPORTED_LOCALES).toEqual(['ru'])
    expect(i18n.locale).toBe(DEFAULT_LOCALE)
  })

  it('строка по ключу реестра', () => {
    expect(t('app.vhod.title.title')).toBe('Вход')
    expect(t('app.vhod.submitting.status')).toBe('Вход…')
  })

  it('подстановка — значение на месте имени', () => {
    expect(t('app.shell.side-show.aria', { name: 'Дозвон в клинику' })).toBe(
      'Показать панель: Дозвон в клинику',
    )
  })

  it.each([
    [1, '1 ответ'],
    [3, '3 ответа'],
    [5, '5 ответов'],
    [21, '21 ответ'],
    [112, '112 ответов'],
  ])('plural по правилам русского языка: %i — «%s»', (count, text) => {
    expect(t('karta.kommentarii-karty.replies.caption', { count })).toBe(text)
  })

  it('select — ветка по значению, иначе other', () => {
    expect(t('app.shell.nav-toggle.tooltip', { state: 'open' })).toBe('Свернуть панель разделов')
    expect(t('app.shell.nav-toggle.tooltip', { state: 'closed' })).toBe(
      'Развернуть панель разделов',
    )
  })

  it('дополнение к реестру — в том же каталоге и в том же формате', () => {
    expect(t('app.shell.leave-unsaved.confirm-title')).toBe('Уйти без правки?')
    expect(t('app.shell.leave-unsaved.confirm-body', { state: 'writing' })).toBe(
      'Если уйти сейчас, правка пропадёт: она ещё записывается',
    )
    expect(t('app.shell.leave-unsaved.confirm-body', { state: 'failed' })).toBe(
      'Если уйти сейчас, правка пропадёт: её не записали',
    )
  })

  it('выбор ветки в начале фразы и подстановка в её середине', () => {
    expect(t('karta.holst.write-conflict.inline-message', { cause: 'files' })).toBe(
      'Карту перезагрузили из файлов, пока вы правили. Правка не пропала — обновите карту и повторите',
    )
    expect(
      t('karta.element.write-rejected-panel.inline-message', { reason: 'нет такой дорожки' }),
    ).toBe(
      'Кабинет не записал правку: нет такой дорожки. Введённое не пропало — исправьте и повторите',
    )
  })
})
