'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { FormGroup, FormRow } from '@/components/ui/Form'
import { CustomDateInput } from '@/components/ui/CustomDateInput'
import { cn, haptic, localToday } from '@/lib/utils'
import {
  type Period, usePeriod, stepPeriod, canStepForward, containsToday, samePeriod,
  periodLabel, thisMonth, monthPeriod, yearPeriod, weekPeriod, lastDays, ALL_TIME, parseYmd,
} from '@/lib/period'

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function rangeCaption(p: Period): string {
  if (p.kind === 'all') return 'Everything you’ve logged'
  const a = parseYmd(p.start), b = parseYmd(p.end)
  const sameYear = a.getFullYear() === b.getFullYear()
  return `${MON[a.getMonth()]} ${a.getDate()}${sameYear ? '' : `, ${a.getFullYear()}`} – ${MON[b.getMonth()]} ${b.getDate()}, ${b.getFullYear()}`
}

/**
 * The period lens at the top of Out and In: ‹ December › — arrows step by the
 * period's own size, the label opens the picker. Shared between the screens.
 */
export function PeriodBar({ className }: { className?: string }) {
  const [period, setPeriod] = usePeriod()
  const [open, setOpen] = useState(false)
  const dirRef = useRef(0)
  const today = localToday()
  const canBack = period.kind !== 'all'
  const canFwd  = canStepForward(period, today)
  const isNow   = containsToday(period, today) && period.kind !== 'all'

  const step = (dir: -1 | 1) => {
    if (dir < 0 ? !canBack : !canFwd) return
    haptic('tap')
    dirRef.current = dir
    setPeriod(stepPeriod(period, dir))
  }
  const pick = (p: Period) => {
    dirRef.current = p.start < period.start ? -1 : p.start > period.start ? 1 : 0
    setPeriod(p)
  }

  const key = `${period.kind}:${period.start}:${period.end}`
  return (
    <>
      <div className={cn('relative mx-4 mt-3 flex items-center gap-1 select-none', className)}>
        <ArrowBtn label="Previous period" disabled={!canBack} onClick={() => step(-1)}><ChevronLeft size={18} strokeWidth={2.2} /></ArrowBtn>
        <button
          type="button"
          onClick={() => { haptic('tap'); setOpen(true) }}
          className="flex-1 min-w-0 flex flex-col items-center py-1 px-12 rounded-[12px] active:bg-[rgb(var(--rgb-ink)/0.05)] transition-colors"
          aria-label={`Period: ${periodLabel(period, today)}. Change`}
        >
          <span key={key} className="period-swap flex items-center gap-1" style={{ ['--dx' as string]: `${dirRef.current * 14}px` }}>
            <span className="text-[17px] font-semibold text-ink tracking-[-0.01em] truncate">{periodLabel(period, today)}</span>
            <ChevronDown size={14} strokeWidth={2.4} className="text-ink-faint flex-shrink-0 mt-[1px]" />
          </span>
          <span key={key + 'c'} className="period-swap text-[11px] text-ink-muted mt-0.5" style={{ ['--dx' as string]: `${dirRef.current * 14}px`, animationDelay: '30ms' }}>
            {rangeCaption(period)}
          </span>
        </button>
        {/* Floats beside the next arrow, out of the layout, so the label never shifts */}
        {!isNow && (
          <button
            type="button"
            onClick={() => { haptic('tap'); pick(thisMonth(today)) }}
            className="now-chip absolute top-1/2 h-[26px] px-2.5 rounded-full text-[12px] font-semibold"
            style={{ right: 42, background: 'rgb(var(--accent-rgb) / 0.14)', color: 'var(--accent)' }}
          >
            Now
          </button>
        )}
        <ArrowBtn label="Next period" disabled={!canFwd} onClick={() => step(1)}><ChevronRight size={18} strokeWidth={2.2} /></ArrowBtn>
      </div>
      <PeriodSheet open={open} onClose={() => setOpen(false)} value={period} onPick={p => { pick(p); setOpen(false) }} />
    </>
  )
}

function ArrowBtn({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-ink transition-[opacity,transform] active:scale-90 disabled:opacity-25"
      style={{ background: 'rgb(var(--rgb-ink) / 0.06)' }}
    >
      {children}
    </button>
  )
}

// ── Picker ──────────────────────────────────────────────────────────────────

type Quick = { id: string; label: string; make: (t: string) => Period }
const QUICK: Quick[] = [
  { id: 'tw', label: 'This week',    make: t => weekPeriod(t) },
  { id: 'lw', label: 'Last week',    make: t => stepPeriod(weekPeriod(t), -1) },
  { id: 'tm', label: 'This month',   make: t => thisMonth(t) },
  { id: 'lm', label: 'Last month',   make: t => stepPeriod(thisMonth(t), -1) },
  { id: 'd30', label: 'Last 30 days', make: t => lastDays(30, t) },
  { id: 'd90', label: 'Last 90 days', make: t => lastDays(90, t) },
  { id: 'ty', label: 'This year',    make: t => yearPeriod(parseYmd(t).getFullYear()) },
  { id: 'ly', label: 'Last year',    make: t => yearPeriod(parseYmd(t).getFullYear() - 1) },
  { id: 'all', label: 'All time',    make: () => ALL_TIME },
]

function PeriodSheet({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: Period; onPick: (p: Period) => void }) {
  const today = localToday()
  const t = parseYmd(today)
  const [year, setYear] = useState(t.getFullYear())
  const [from, setFrom] = useState(value.start || today)
  const [to,   setTo]   = useState(value.end   || today)

  // Open on the year being looked at, with the current range in the custom fields
  useEffect(() => {
    if (!open) return
    setYear(value.start ? parseYmd(value.start).getFullYear() : t.getFullYear())
    setFrom(value.start || today)
    setTo(value.end || today)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const choose = (p: Period) => { haptic('confirm'); onPick(p) }
  const selMonth = value.kind === 'month' ? parseYmd(value.start) : null
  const wholeYear = value.kind === 'year' && parseYmd(value.start).getFullYear() === year
  const rangeOk = from && to && from <= to

  return (
    <Sheet open={open} onClose={onClose} title="Period" cancelLabel="Close">
      <FormGroup header="Quick" plain>
        <div className="flex flex-wrap gap-2 px-1">
          {QUICK.map(q => {
            const p = q.make(today)
            const active = samePeriod(p, value)
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => choose(p)}
                className={cn('h-[34px] px-3.5 rounded-full text-[14px] transition-colors select-none',
                  active ? 'bg-gold text-[var(--accent-ink)] font-semibold' : 'text-ink')}
                style={active ? undefined : { background: 'rgb(var(--rgb-ink) / 0.08)' }}
              >
                {q.label}
              </button>
            )
          })}
        </div>
      </FormGroup>

      <FormGroup header="Month" plain>
        <div className="rounded-[16px] p-3" style={{ background: 'rgb(var(--rgb-ink) / 0.055)' }}>
          <div className="flex items-center gap-2 mb-3">
            <ArrowBtn label="Previous year" disabled={false} onClick={() => { haptic('tap'); setYear(y => y - 1) }}><ChevronLeft size={16} strokeWidth={2.2} /></ArrowBtn>
            <span key={year} className="period-swap flex-1 text-center text-[17px] font-semibold text-ink tabular-nums">{year}</span>
            <ArrowBtn label="Next year" disabled={year >= t.getFullYear()} onClick={() => { haptic('tap'); setYear(y => y + 1) }}><ChevronRight size={16} strokeWidth={2.2} /></ArrowBtn>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {MON.map((m, i) => {
              const future = year > t.getFullYear() || (year === t.getFullYear() && i > t.getMonth())
              const active = !!selMonth && selMonth.getFullYear() === year && selMonth.getMonth() === i
              const current = year === t.getFullYear() && i === t.getMonth()
              return (
                <button
                  key={m}
                  type="button"
                  disabled={future}
                  onClick={() => choose(monthPeriod(year, i))}
                  className={cn('h-[44px] rounded-[12px] text-[14px] font-medium transition-[background,transform] active:scale-95 disabled:opacity-25 select-none',
                    active ? 'bg-gold text-[var(--accent-ink)] font-semibold' : 'text-ink')}
                  style={active ? undefined : current
                    ? { boxShadow: 'inset 0 0 0 1.5px rgb(var(--accent-rgb) / 0.55)' }
                    : undefined}
                >
                  {m}
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => choose(yearPeriod(year))}
            className={cn('mt-2 w-full h-[40px] rounded-[12px] text-[14px] font-medium transition-colors select-none',
              wholeYear ? 'bg-gold text-[var(--accent-ink)] font-semibold' : 'text-ink')}
            style={wholeYear ? undefined : { background: 'rgb(var(--rgb-ink) / 0.06)' }}
          >
            All of {year}
          </button>
        </div>
      </FormGroup>

      <FormGroup header="Custom range">
        <FormRow label="From">
          <CustomDateInput value={from} onChange={setFrom} max={to || today} className="sheet-date-input bg-transparent text-right text-[16px] text-ink outline-none" />
        </FormRow>
        <FormRow label="To">
          <CustomDateInput value={to} onChange={setTo} min={from} max={today} className="sheet-date-input bg-transparent text-right text-[16px] text-ink outline-none" />
        </FormRow>
      </FormGroup>
      <button
        type="button"
        disabled={!rangeOk}
        onClick={() => rangeOk && choose({ kind: 'range', start: from, end: to })}
        className="mt-3 w-full h-[46px] rounded-[14px] text-[15px] font-semibold gradient-gold text-[var(--accent-ink)] disabled:opacity-40 transition-opacity select-none"
      >
        Show this range
      </button>
    </Sheet>
  )
}

/**
 * Bottom of a period's list: the count, and a step back to the period before
 * — browsing history a period at a time instead of one endless feed.
 */
export function PeriodEnd({ count, noun, period, onStep }: { count: number; noun: string; period: Period; onStep: (p: Period) => void }) {
  const today = localToday()
  const prev = stepPeriod(period, -1)
  const plural = count === 1 ? noun : noun.endsWith('y') ? `${noun.slice(0, -1)}ies` : `${noun}s`
  return (
    <div className="pt-2 pb-1 flex flex-col items-center gap-2.5 select-none">
      {count > 0 && <p className="text-[11px] text-ink-faint">
        {period.kind === 'all' ? `That’s all ${count} ${plural}.` : `${count} ${plural} · ${periodLabel(period, today)}`}
      </p>}
      {period.kind !== 'all' && (
        <button
          type="button"
          onClick={() => { haptic('tap'); onStep(prev); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
          className="h-[36px] pl-3.5 pr-3 rounded-full flex items-center gap-1 text-[13px] font-semibold text-ink transition-transform active:scale-95"
          style={{ background: 'rgb(var(--rgb-ink) / 0.07)' }}
        >
          <ChevronLeft size={15} strokeWidth={2.4} className="text-ink-muted" />
          {periodLabel(prev, today)}
        </button>
      )}
    </div>
  )
}
