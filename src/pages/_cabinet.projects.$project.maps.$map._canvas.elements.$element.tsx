import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { SidePanel } from '@/shared/ui/side-panel'

export const Route = createFileRoute(
  '/_cabinet/projects/$project/maps/$map/_canvas/elements/$element',
)({
  component: ElementPage,
})

function ElementPage() {
  const { element } = Route.useParams()
  // Другой элемент всегда открывает панель, даже если прежнюю скрыли.
  return <ElementPanel key={element} element={element} />
}

function ElementPanel({ element }: { element: string }) {
  const [open, setOpen] = useState(true)
  return (
    <SidePanel label="Элемент карты" title={element} open={open} onOpenChange={setOpen}>
      <p className="m-0 text-secondary">Сведений об элементе пока нет</p>
    </SidePanel>
  )
}
