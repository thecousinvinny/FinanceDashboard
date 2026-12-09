import { cn } from '@/lib/utils'

interface PillProps {
  label:    string
  active?:  boolean
  onClick?: () => void
  className?: string
}

export function Pill({ label, active, onClick, className }: PillProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'px-4 py-2 rounded-pill text-[12px] font-semibold transition-all select-none',
        active
          ? 'gradient-gold text-white'
          : 'bg-bg-surface border border-ink/[0.06] text-ink-muted hover:text-ink',
        className,
      )}
    >
      {label}
    </button>
  )
}

/** A pill toggle group — liquid sliding indicator between options */
interface PillGroupProps<T extends string> {
  options:  T[]
  value:    T
  onChange: (v: T) => void
}

export function PillGroup<T extends string>({ options, value, onChange }: PillGroupProps<T>) {
  const n           = options.length
  const activeIndex = Math.max(0, options.indexOf(value))

  // iOS-style segmented control: one thumb slid with transform (composited),
  // neutral so it reads as a control, not an accent.
  return (
    <div className="relative flex rounded-[12px] p-[3px]" style={{ background: 'rgb(var(--rgb-ink) / 0.06)' }}>
      <div
        aria-hidden
        className="absolute pointer-events-none"
        style={{
          top: 3, bottom: 3, left: 3,
          width: `calc((100% - 6px) / ${n})`,
          borderRadius: 9,
          background: 'var(--seg-thumb, rgb(var(--rgb-ink) / 0.14))',
          boxShadow: '0 1px 3px rgb(0 0 0 / 0.18)',
          transform: `translateX(${activeIndex * 100}%)`,
          transition: 'transform 0.45s cubic-bezier(0.32, 0.72, 0, 1)',
        }}
      />
      {options.map(opt => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className="relative z-10 flex-1 h-[34px] text-[13px] font-semibold select-none"
          style={{
            color:      opt === value ? 'rgb(var(--rgb-ink))' : 'rgb(var(--rgb-ink-muted))',
            transition: 'color 0.3s ease',
          }}
        >
          {opt}
        </button>
      ))}
    </div>
  )
}
