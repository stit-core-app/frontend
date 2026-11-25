import { useState } from 'react'

export function useToggle(): [boolean, () => void] {
  const [on, setOn] = useState(false)
  return [on, () => setOn((value) => !value)]
}
