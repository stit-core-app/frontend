// Рисунки статьи «Что такое карта — за минуту» — с доски Базы знаний: пример «Запись к врачу» знаками и цветами
// холста. О чём рисунок — в полную силу, остальное приглушено. Подписи на рисунке — шрифтом страницы.
import type { ReactNode } from 'react'

function Figure({ view, label, children }: { view: string; label: string; children: ReactNode }) {
  return (
    <svg viewBox={view} role="img" aria-label={label} className="block w-full h-auto">
      {children}
    </svg>
  )
}

export function LanesFigure({ label }: { label: string }) {
  return (
    <Figure view="0 0 640 288" label={label}>
      <rect x="0" y="0" width="640" height="72" fill="var(--map-lane-1)" />
      <rect x="0" y="72" width="640" height="72" fill="var(--map-lane-2)" />
      <rect x="0" y="144" width="640" height="72" fill="var(--map-lane-3)" />
      <rect x="0" y="216" width="640" height="72" fill="var(--map-lane-4)" />
      <path
        d="M0 72H640M0 144H640M0 216H640M160 0V288"
        fill="none"
        stroke="var(--map-rule)"
        strokeWidth="1"
      />
      <g
        transform="translate(16 10) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="23" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Пациент
      </text>
      <g
        transform="translate(16 82) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="95" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Администратор
      </text>
      <g
        transform="translate(16 154) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="167" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Врач
      </text>
      <g
        transform="translate(16 226) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="239" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Лаборатория
      </text>
      <g opacity="0.32">
        <path d="M160 36H190" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
        <path d="M202 36L190 41.4L190 30.6Z" fill="var(--map-ink)" />
        <path d="M238 36H406" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
        <path d="M418 36L406 41.4L406 30.6Z" fill="var(--map-ink)" />
        <path d="M454 36H640" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
        <path
          d="M220 54V90.01"
          fill="none"
          stroke="var(--map-ink)"
          strokeWidth="2.88"
          strokeDasharray="0 12"
          strokeLinecap="round"
        />
        <path
          d="M436 54V162.01"
          fill="none"
          stroke="var(--map-ink)"
          strokeWidth="2.88"
          strokeDasharray="0 12"
          strokeLinecap="round"
        />
        <path d="M238 108H328V180H406" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
        <path d="M418 180L406 185.4L406 174.6Z" fill="var(--map-ink)" />
        <path d="M454 180H544V108H640" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
        <circle cx="220" cy="36" r="12" fill="var(--map-ink)" />
        <circle cx="220" cy="108" r="12" fill="var(--map-ink)" />
        <circle cx="436" cy="36" r="12" fill="var(--map-ink)" />
        <circle cx="436" cy="180" r="12" fill="var(--map-ink)" />
      </g>
    </Figure>
  )
}

export function PointsFigure({ label }: { label: string }) {
  return (
    <Figure view="0 0 640 192" label={label}>
      <rect x="0" y="0" width="640" height="96" fill="var(--map-lane-1)" />
      <rect x="0" y="96" width="640" height="96" fill="var(--map-lane-2)" />
      <path d="M0 96H640M160 0V192" fill="none" stroke="var(--map-rule)" strokeWidth="1" />
      <g
        transform="translate(16 10) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="23" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Пациент
      </text>
      <g
        transform="translate(16 106) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="119" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Администратор
      </text>
      <g opacity="0.32">
        <path d="M160 48H190" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
        <path d="M202 48L190 53.4L190 42.6Z" fill="var(--map-ink)" />
        <path
          d="M238 48H406"
          fill="none"
          stroke="var(--map-ink)"
          strokeWidth="2.88"
          strokeDasharray="16.8 12"
        />
        <path d="M418 48L406 53.4L406 42.6Z" fill="var(--map-ink)" />
        <path
          d="M454 48H640"
          fill="none"
          stroke="var(--map-ink)"
          strokeWidth="2.88"
          strokeDasharray="16.8 12"
        />
        <path
          d="M220 66V126.01"
          fill="none"
          stroke="var(--map-ink)"
          strokeWidth="2.88"
          strokeDasharray="0 12"
          strokeLinecap="round"
        />
        <path
          d="M436 66V126.01"
          fill="none"
          stroke="var(--map-ink)"
          strokeWidth="2.88"
          strokeDasharray="0 12"
          strokeLinecap="round"
        />
        <path d="M238 144H406" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
        <path d="M418 144L406 149.4L406 138.6Z" fill="var(--map-ink)" />
        <path
          d="M454 144H640"
          fill="none"
          stroke="var(--map-ink)"
          strokeWidth="2.88"
          strokeDasharray="16.8 12"
        />
      </g>
      <circle cx="220" cy="48" r="12" fill="var(--map-ink)" />
      <text x="232" y="68.6" fontSize="14" fontWeight="700" fill="var(--map-ink)">
        Дозвон в клинику
        <tspan fontWeight="400" fill="var(--map-note)">
          , 3
        </tspan>
      </text>
      <circle cx="220" cy="144" r="12" fill="var(--map-ink)" />
      <text x="232" y="164.6" fontSize="14" fontWeight="700" fill="var(--map-ink)">
        Подбор врача и слота
        <tspan fontWeight="400" fill="var(--map-note)">
          , 4
        </tspan>
      </text>
      <circle cx="436" cy="48" r="12" fill="var(--map-ink)" />
      <text x="448" y="68.6" fontSize="14" fontWeight="700" fill="var(--map-ink)">
        Подтверждение записи
        <tspan fontWeight="400" fill="var(--map-note)">
          , 6
        </tspan>
      </text>
      <circle cx="436" cy="144" r="12" fill="var(--map-ink)" />
      <text x="448" y="164.6" fontSize="14" fontWeight="700" fill="var(--map-ink)">
        Внесение записи в{' '}
        <tspan x="448" dy="18">
          расписание
          <tspan fontWeight="400" fill="var(--map-note)">
            , 5
          </tspan>
        </tspan>
      </text>
    </Figure>
  )
}

export function LinesFigure({ label }: { label: string }) {
  return (
    <Figure view="0 0 640 192" label={label}>
      <rect x="0" y="0" width="640" height="96" fill="var(--map-lane-1)" />
      <rect x="0" y="96" width="640" height="96" fill="var(--map-lane-2)" />
      <path d="M0 96H640M160 0V192" fill="none" stroke="var(--map-rule)" strokeWidth="1" />
      <g
        transform="translate(16 10) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="23" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Пациент
      </text>
      <g
        transform="translate(16 106) scale(0.6667)"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0" />
        <path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2" />
      </g>
      <text x="40" y="119" fontSize="14" fontWeight="600" fill="var(--map-ink)">
        Администратор
      </text>
      <g opacity="0.32">
        <circle cx="268" cy="48" r="12" fill="var(--map-ink)" />
        <text x="280" y="68.6" fontSize="14" fontWeight="700" fill="var(--map-ink)">
          Дозвон в клинику
          <tspan fontWeight="400" fill="var(--map-note)">
            , 3
          </tspan>
        </text>
        <circle cx="268" cy="144" r="12" fill="var(--map-ink)" />
        <text x="280" y="164.6" fontSize="14" fontWeight="700" fill="var(--map-ink)">
          Подбор врача и слота
          <tspan fontWeight="400" fill="var(--map-note)">
            , 4
          </tspan>
        </text>
      </g>
      <path d="M160 48H238" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
      <path d="M250 48L238 53.4L238 42.6Z" fill="var(--map-ink)" />
      <path
        d="M286 48H418M603.2 48H640"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2.88"
        strokeDasharray="16.8 12"
      />
      <text x="437" y="52" fontSize="12" fill="var(--map-ink)">
        не всегда дозванивается
      </text>
      <path
        d="M268 66V126.01"
        fill="none"
        stroke="var(--map-ink)"
        strokeWidth="2.88"
        strokeDasharray="0 12"
        strokeLinecap="round"
      />
      <path d="M286 144H501.6" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
      <path d="M513.6 144L501.6 149.4L501.6 138.6Z" fill="var(--map-ink)" />
      <path
        d="M540 123.6L560.4 144L540 164.4L519.6 144Z"
        fill="var(--map-paper)"
        stroke="var(--map-ink)"
        strokeWidth="2.88"
      />
      <path d="M560.4 144H640" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
      <text x="568.4" y="138" fontSize="11" fill="var(--map-ink)">
        Да
      </text>
      <text
        x="540"
        y="181.4"
        fontSize="14"
        fontWeight="700"
        fill="var(--map-ink)"
        textAnchor="middle"
      >
        Слот ещё свободен?
      </text>
    </Figure>
  )
}

// Точка и её линия над блоком: блок под точкой — текст, имени рисунку не нужно.
export function UnderMark() {
  return (
    <svg viewBox="0 0 640 40" aria-hidden="true" className="block w-full h-auto">
      <path d="M70 28H640" fill="none" stroke="var(--map-ink)" strokeWidth="2.88" />
      <circle cx="52" cy="28" r="12" fill="var(--map-ink)" />
    </svg>
  )
}

// Знаки легенды — в порядке подписей легенды статьи.
export const LEGEND_SIGNS: readonly ReactNode[] = [
  <svg key="1" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <circle cx="1.5" cy="1" r="0.5" fill="var(--map-ink)" />
  </svg>,
  <svg key="2" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <path d="M0.1 1H2.4" fill="none" stroke="var(--map-ink)" strokeWidth="0.12" />
    <path d="M2.9 1L2.4 0.775L2.4 1.225Z" fill="var(--map-ink)" />
  </svg>,
  <svg key="3" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <circle
      cx="1.5"
      cy="1"
      r="0.44"
      fill="var(--map-paper)"
      stroke="var(--map-ink)"
      strokeWidth="0.12"
    />
  </svg>,
  <svg key="4" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <path
      d="M0.1 1H2.4"
      fill="none"
      stroke="var(--map-ink)"
      strokeWidth="0.12"
      strokeDasharray="0.7 0.5"
    />
    <path d="M2.9 1L2.4 0.775L2.4 1.225Z" fill="var(--map-ink)" />
  </svg>,
  <svg key="5" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <circle cx="1.5" cy="1.2" r="0.5" fill="var(--map-ink)" />
    <path
      d="M0.76 1.2A0.74 0.74 0 0 1 2.24 1.2"
      fill="none"
      stroke="var(--map-ink)"
      strokeWidth="0.12"
    />
  </svg>,
  <svg key="6" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <path
      d="M1.5 0.1V1.9"
      fill="none"
      stroke="var(--map-ink)"
      strokeWidth="0.12"
      strokeDasharray="0 0.5"
      strokeLinecap="round"
    />
  </svg>,
  <svg key="7" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <path
      d="M1.5 0.21L2.29 1L1.5 1.79L0.71 1Z"
      fill="var(--map-paper)"
      stroke="var(--map-ink)"
      strokeWidth="0.12"
    />
  </svg>,
  <svg key="8" viewBox="0 0 3 2" aria-hidden="true" className="flex-none w-12 h-8">
    <path
      d="M1.5 0.485L2.015 1L1.5 1.515L0.985 1Z"
      fill="var(--map-paper)"
      stroke="var(--map-ink)"
      strokeWidth="0.12"
    />
  </svg>,
]
