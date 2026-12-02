import type { TextKey } from '@/shared/i18n'

export type Section = 'map' | 'files' | 'help'

// Экран сам объявляет, какой раздел слева выделить и нужен ли ему каркас полотна — лист без полей и прокрутки;
// остальным каркас даёт поля и свою прокрутку. Значения вложенного маршрута важнее. Пока данные экрана в пути,
// экран ожидания показывает его заготовку: заголовок листа и слово статуса. Данные не пришли — под тем же заголовком
// сообщение у места (failed): что не открылось, причина и «Повторить».
declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    section?: Section
    canvas?: boolean
    loading?: {
      title: TextKey
      status: TextKey
      failed?: { message: TextKey; retry: TextKey }
    }
  }
}
