import { useQuery } from '@tanstack/react-query'
import { createLazyFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { type XpmNode, xpmMapQueryOptions } from '@/entities/xpm-map'
import { keyed } from '@/shared/lib'
import { SidePanel } from '@/shared/ui/side-panel'

export const Route = createLazyFileRoute(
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
  const { project, map } = Route.useParams()
  const { data } = useQuery({ ...xpmMapQueryOptions(project, map), enabled: false })
  const node = data?.content.nodes.find((item) => `${item.type}-${item.id}` === element)
  return (
    <SidePanel
      label="Элемент карты"
      title={node?.name ?? element}
      open={open}
      onOpenChange={setOpen}
    >
      {node ? (
        <>
          {node.note && <p>{node.note}</p>}
          <ItemList title="Вход" items={node.in} />
          <ItemList title="Выход" items={node.out} />
        </>
      ) : (
        <p className="m-0 text-secondary">Сведений об элементе пока нет</p>
      )}
    </SidePanel>
  )
}

function ItemList({ title, items }: { title: string; items: XpmNode['in'] }) {
  if (!items?.length) return null
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {keyed(
          items.map((item) => (typeof item === 'string' ? item : item.text)),
          (text) => text,
        ).map(({ key, item }) => (
          <li key={key}>{item}</li>
        ))}
      </ul>
    </section>
  )
}
