'use client'

import { useLayoutEffect, useState, type ReactNode } from 'react'
import { afterSlideTimeout, useScreenVisit } from '@/lib/tab-nav'

/**
 * One horizontal ranked bar — Out's category breakdowns and In's monthly
 * income use this same component so bars of the same kind look the same.
 * 40px clipped track, a semantic gradient fill grown with scaleX (composited)
 * once per screen visit after the tab slide, label left, amount right.
 */
export function RankBar({ label, icon, note, amount, pct, index, tone = 'expense', amountTone, onClick, isExpanded }: {
  label:   string
  icon?:   ReactNode
  note?:   string
  amount:  string
  pct:     number          // 0–100
  index:   number          // stagger
  tone?:   'expense' | 'income'
  /** amount color; defaults to the tone */
  amountTone?: 'tone' | 'ink'
  onClick?:    () => void
  isExpanded?: boolean
}) {
  const visit = useScreenVisit()
  const [grown, setGrown] = useState(false)
  useLayoutEffect(() => {
    setGrown(false)
    if (visit === 0) return
    return afterSlideTimeout(() => setGrown(true), 50)
  }, [visit])

  const rgb = tone === 'income' ? 'var(--sem-income-rgb)' : 'var(--sem-expense-rgb)'
  const amountColor = amountTone === 'ink'
    ? 'rgb(var(--rgb-ink))'
    : tone === 'income' ? 'var(--sem-income)' : 'var(--sem-expense)'

  const inner = (
    <div style={{ position: 'relative', height: 40, borderRadius: 12, overflow: 'hidden', background: 'rgb(var(--rgb-ink) / 0.06)' }}>
      <div style={{
        position: 'absolute', left: 0, top: 0, bottom: 0, width: '100%',
        background: `linear-gradient(90deg, rgba(${rgb},0.40), rgba(${rgb},0.12))`,
        transform: `scaleX(${grown ? Math.max(0, Math.min(100, pct)) / 100 : 0})`,
        transformOrigin: 'left',
        transition: grown ? `transform 600ms cubic-bezier(0.22, 1, 0.36, 1) ${index * 80}ms` : 'none',
      }} />
      <div style={{ position: 'absolute', left: 14, right: 14, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          {icon}
          <span style={{ fontSize: 13, fontWeight: 500, color: 'rgb(var(--rgb-ink))', whiteSpace: 'nowrap' }}>{label}</span>
          {note && <span style={{ fontSize: 11, color: 'rgb(var(--rgb-ink-muted))', whiteSpace: 'nowrap' }}>{note}</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: amountColor, fontVariantNumeric: 'tabular-nums' }}>{amount}</span>
          {onClick && (
            <span style={{
              fontSize: 13, color: 'rgb(var(--rgb-ink-faint))',
              transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
              transition: 'transform 200ms ease', display: 'inline-block', lineHeight: 1,
            }}>›</span>
          )}
        </div>
      </div>
    </div>
  )

  if (onClick) {
    return (
      <button onClick={onClick} className="w-full text-left select-none" style={{ WebkitUserSelect: 'none' }}>
        {inner}
      </button>
    )
  }
  return inner
}
