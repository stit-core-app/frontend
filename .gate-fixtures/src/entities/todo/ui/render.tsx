import { useEffect, useRef } from 'react'

export function Title({ title }: { title: string }) {
  document.title = title
  return <h2>{title}</h2>
}

export function Counter() {
  const renders = useRef(0)
  renders.current += 1
  return <p>{renders.current}</p>
}

export function Stale({ id }: { id: string }) {
  useEffect(() => {
    document.title = `задача ${id}`
  }, [])
  return <p>{id}</p>
}

export function Conditional({ on }: { on: boolean }) {
  if (on) {
    useEffect(() => {
      document.title = 'вкл'
    }, [])
  }
  return null
}
