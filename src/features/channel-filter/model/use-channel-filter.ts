import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { type Choice, liveChoices, readChoices, writeChoices } from './filter'

// Выбор фильтра карты: у каждой карты свой, живёт во вкладке — перезагрузку и смену вида переживает.
export function useChannelFilter(place: string, map: XpmMap) {
  const [stored, setStored] = useState<Choice[]>(() => readChoices(place))
  return {
    choices: liveChoices(map, stored),
    choose: (next: Choice[]) => {
      writeChoices(place, next)
      setStored(next)
    },
  }
}
