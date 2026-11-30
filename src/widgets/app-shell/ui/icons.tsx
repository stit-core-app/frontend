import type { ReactNode } from 'react'

// Значки оболочки — контуром, как в макете: штрих 2 по сетке 24, цвет — от текста.
function Icon({ size = 20, children }: { size?: 16 | 20; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {children}
    </svg>
  )
}

export function MapIcon() {
  return (
    <Icon>
      <path d="M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13M9 4v13M15 7v13" />
    </Icon>
  )
}

export function FilesIcon() {
  return (
    <Icon>
      <path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2" />
    </Icon>
  )
}

export function KnowledgeIcon() {
  return (
    <Icon>
      <path d="M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6l0 13M12 6l0 13M21 6l0 13" />
    </Icon>
  )
}

export function HelpIcon() {
  return (
    <Icon>
      <path d="M7.5 8a4.5 4.5 0 1 1 6.75 3.9c-1.4 .8 -2.25 1.7 -2.25 3.1" />
      <path d="M12 20v.01" />
    </Icon>
  )
}

export function ProfileIcon() {
  return (
    <Icon>
      <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
      <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
    </Icon>
  )
}

export function PanelIcon({ wide }: { wide: boolean }) {
  return (
    <Icon size={16}>
      <path
        d={
          wide
            ? 'M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2zM9 4v16M15 10l-2 2l2 2'
            : 'M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2zM9 4v16M14 10l2 2l-2 2'
        }
      />
    </Icon>
  )
}

export function ChevronIcon() {
  return (
    <Icon size={16}>
      <path d="M6 9l6 6l6 -6" />
    </Icon>
  )
}

export function CheckIcon() {
  return (
    <Icon size={16}>
      <path d="M5 12l5 5l10 -10" />
    </Icon>
  )
}
