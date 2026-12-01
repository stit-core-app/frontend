import type { XpmLane } from '@/entities/xpm-map'

// Человек или машина; без указания формы — человек, как в нотации.
export function Icon({ form, size }: { form: XpmLane['form']; size: number }) {
  return (
    <svg className="xpm-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {form === 'машина' ? (
        <>
          <rect x="3" y="4" width="18" height="11" rx="2" />
          <path d="M12 15v5M8 20h8" />
        </>
      ) : (
        <>
          <circle cx="12" cy="7" r="3" />
          <path d="M5 21c0-3.87 3.13-7 7-7s7 3.13 7 7" />
        </>
      )}
    </svg>
  )
}
