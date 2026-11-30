import { createFileRoute, notFound } from '@tanstack/react-router'

// Адрес вне реестра маршрутов: экран «не найдено» — у охраны кабинета, гость сначала входит.
export const Route = createFileRoute('/_cabinet/$')({
  loader: () => {
    throw notFound()
  },
})
