'use client'

import { useSyncExternalStore } from 'react'
import { localToday } from '@/lib/utils'
import { getWeekStartsMonday } from '@/lib/week-start'

/**
 * The time lens Out and In read their stats and lists through. One shared
 * period: pick "Last month" on Out and In shows last month too.
 * Dates are inclusive `YYYY-MM-DD`; `all` has no bounds.
 */
export type PeriodKind = 'week' | 'month' | 'year' | 'days' | 'range' | 'all'
export interface Period { kind: PeriodKind; start: string; end: string }

const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const addDays = (s: string, n: number) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d) }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MON    = MONTHS.map(m => m.slice(0, 3))

export function monthPeriod(y: number, m: number): Period {   // m: 0-11
  return { kind: 'month', start: ymd(new Date(y, m, 1)), end: ymd(new Date(y, m + 1, 0)) }
}
export function yearPeriod(y: number): Period {
  return { kind: 'year', start: `${y}-01-01`, end: `${y}-12-31` }
}
export function weekPeriod(containing: string): Period {
  const d = parseYmd(containing)
  const back = getWeekStartsMonday() ? (d.getDay() + 6) % 7 : d.getDay()
  const start = addDays(containing, -back)
  return { kind: 'week', start, end: addDays(start, 6) }
}
export function lastDays(n: number, today = localToday()): Period {
  return { kind: 'days', start: addDays(today, -(n - 1)), end: today }
}
export const ALL_TIME: Period = { kind: 'all', start: '', end: '' }

export function thisMonth(today = localToday()): Period {
  const d = parseYmd(today); return monthPeriod(d.getFullYear(), d.getMonth())
}

/** Step a period back (−1) or forward (+1) by its own size. */
export function stepPeriod(p: Period, dir: -1 | 1): Period {
  const s = parseYmd(p.start)
  switch (p.kind) {
    case 'month': return monthPeriod(s.getFullYear(), s.getMonth() + dir)
    case 'year':  return yearPeriod(s.getFullYear() + dir)
    case 'week':  return { kind: 'week', start: addDays(p.start, 7 * dir), end: addDays(p.end, 7 * dir) }
    case 'all':   return p
    default: {
      const len = Math.round((parseYmd(p.end).getTime() - s.getTime()) / 86_400_000) + 1
      return { kind: p.kind, start: addDays(p.start, len * dir), end: addDays(p.end, len * dir) }
    }
  }
}

export const canStepForward = (p: Period, today = localToday()) => p.kind !== 'all' && p.end < today
export const containsToday  = (p: Period, today = localToday()) => p.kind === 'all' || (p.start <= today && today <= p.end)
export const samePeriod     = (a: Period, b: Period) => a.kind === b.kind && a.start === b.start && a.end === b.end

function shortRange(a: string, b: string): string {
  const x = parseYmd(a), y = parseYmd(b)
  const yr = x.getFullYear() !== y.getFullYear() || x.getFullYear() !== new Date().getFullYear()
  const left  = `${MON[x.getMonth()]} ${x.getDate()}${x.getFullYear() !== y.getFullYear() ? `, ${x.getFullYear()}` : ''}`
  const right = x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear()
    ? `${y.getDate()}` : `${MON[y.getMonth()]} ${y.getDate()}`
  return `${left} – ${right}${yr ? `, ${y.getFullYear()}` : ''}`
}

/** "December", "March 2025", "This week", "2025", "Last 30 days", "Nov 3 – 9" */
export function periodLabel(p: Period, today = localToday()): string {
  const s = p.start ? parseYmd(p.start) : null
  const thisYear = parseYmd(today).getFullYear()
  switch (p.kind) {
    case 'all':   return 'All time'
    case 'month': return s!.getFullYear() === thisYear ? MONTHS[s!.getMonth()] : `${MONTHS[s!.getMonth()]} ${s!.getFullYear()}`
    case 'year':  return String(s!.getFullYear())
    case 'week': {
      const cur = weekPeriod(today)
      if (p.start === cur.start) return 'This week'
      if (p.start === stepPeriod(cur, -1).start) return 'Last week'
      return shortRange(p.start, p.end)
    }
    case 'days': {
      const len = Math.round((parseYmd(p.end).getTime() - s!.getTime()) / 86_400_000) + 1
      return p.end === today ? `Last ${len} days` : shortRange(p.start, p.end)
    }
    default: return shortRange(p.start, p.end)
  }
}

/** Short name for "Show …" links and stat captions: "Nov", "2025", "prior week" */
export function periodShort(p: Period, today = localToday()): string {
  if (p.kind === 'month') return periodLabel(p, today)
  if (p.kind === 'year')  return String(parseYmd(p.start).getFullYear())
  return periodLabel(p, today)
}

// ── Shared store ────────────────────────────────────────────────────────────
let current: Period = thisMonth()
let pinnedToNow = true            // follows the calendar across midnight / month end
const listeners = new Set<() => void>()

export function setPeriod(p: Period) {
  current = p
  pinnedToNow = containsToday(p) && p.kind !== 'range' && p.kind !== 'all'
  listeners.forEach(l => l())
}

function read(): Period {
  // A pinned "current" period rolls over on its own (the screens stay mounted overnight)
  if (pinnedToNow && !containsToday(current)) {
    const t = localToday()
    current = current.kind === 'month' ? thisMonth(t)
      : current.kind === 'year' ? yearPeriod(parseYmd(t).getFullYear())
      : current.kind === 'week' ? weekPeriod(t)
      : current.kind === 'days' ? lastDays(Math.round((parseYmd(current.end).getTime() - parseYmd(current.start).getTime()) / 86_400_000) + 1, t)
      : current
  }
  return current
}

export function usePeriod(): [Period, (p: Period) => void] {
  const p = useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb) } },
    read,
    read,
  )
  return [p, setPeriod]
}

/** Apply a period's bounds to a PostgREST query on a date column. */
export function inPeriod<Q extends { gte: (c: string, v: string) => Q; lte: (c: string, v: string) => Q }>(q: Q, p: Period, col = 'date'): Q {
  if (p.kind === 'all') return q
  return q.gte(col, p.start).lte(col, p.end)
}

/** Every row of a query, paged past PostgREST's 1000-row cap. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const PAGE = 1000
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < PAGE) return out
  }
}
