import * as ReactNamespace from 'react'
import ReactDefault, { memo, default as ReactAlias, useCallback, useMemo } from 'react'

export { useMemo as reexported } from 'react'

export const Memo = memo(function Memo({ items }: { items: string[] }) {
  const sorted = useMemo(() => [...items].sort(), [items])
  const first = useCallback(() => sorted[0], [sorted])
  return <p>{first()}</p>
})

export const viaNamespace = ReactNamespace.useMemo
export const viaDefault = ReactDefault.memo
export const viaAlias = ReactAlias.useCallback
