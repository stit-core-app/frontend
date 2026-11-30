export type Section = 'map' | 'files' | 'knowledge'

// Экран сам объявляет, какой раздел слева выделить и нужен ли ему каркас полотна — лист без полей и прокрутки;
// остальным каркас даёт поля и свою прокрутку. Значения вложенного маршрута важнее.
declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    section?: Section
    canvas?: boolean
  }
}
