import { createLazyFileRoute, getRouteApi, Outlet } from '@tanstack/react-router'

const mapRoute = getRouteApi('/_cabinet/projects/$project/maps/$map')

export const Route = createLazyFileRoute('/_cabinet/projects/$project/maps/$map/_canvas')({
  component: CanvasLayout,
})

function CanvasLayout() {
  const { name } = mapRoute.useLoaderData()
  return (
    <>
      <h1 className="sr-only">Карта «{name}»</h1>
      {/* Место холста: вся рабочая область от шапки до низа окна, без полей. */}
      <div className="grid place-items-center h-full">
        <p className="m-0 text-secondary">Холста карты пока нет</p>
      </div>
      <Outlet />
    </>
  )
}
