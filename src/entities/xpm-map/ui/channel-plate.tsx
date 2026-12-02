import './channel-plate.css'

// Знак направления канала: у входа стрелка входит в черту — «→|», у выхода выходит из неё — «|→»; оба — у канала и
// входа, и выхода. Значки Tabler, линия 2 на поле 24.
export const DIRECTION_SIGNS = {
  in: 'M14 12l-10 0M14 12l-4 4M14 12l-4 -4M20 4l0 16',
  out: 'M20 12l-10 0M20 12l-4 4M20 12l-4 -4M4 4l0 16',
  both: 'M2 12h6M5 9l3 3l-3 3M10 5v14M14 5v14M14 12h7M18 9l3 3l-3 3',
} as const

interface ChannelPlateProps {
  // Короткое слово канала, как под именем точки; в тексте действия — слово, как оно стоит в тексте.
  word: string
  // Канал пункта «Входа» — знак слева, «Выхода» — справа; у канала в тексте действия знака нет.
  side?: 'in' | 'out' | undefined
  tip: string
}

// Плашка канала в тексте пункта (MapChannel, плашки в блоке) — видом горящей плашки. Размеры — от кегля текста вокруг:
// плашка не выше его строки, и текст от неё не растёт.
export function ChannelPlate({ word, side, tip }: ChannelPlateProps) {
  const sign = side && (
    <svg className="xpm-channel-sign" viewBox="0 0 24 24" aria-hidden="true">
      <path d={DIRECTION_SIGNS[side]} />
    </svg>
  )
  return (
    <span className="xpm-channel-plate" data-side={side} data-tip={tip}>
      {side === 'in' && sign}
      {word}
      {side === 'out' && sign}
    </span>
  )
}
