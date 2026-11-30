interface ScreenStubProps {
  title: string
}

// Экран зарегистрирован в маршрутах, но ещё не сделан.
export function ScreenStub({ title }: ScreenStubProps) {
  return (
    <>
      <h1 className="m-0 text-title-lg">{title}</h1>
      <p className="mt-3 text-secondary">Этого экрана пока нет</p>
    </>
  )
}
