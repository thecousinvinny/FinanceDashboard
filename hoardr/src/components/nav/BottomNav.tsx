'use client'

import { useLayoutEffect, useRef } from 'react'
import { Coins, TrendingDown, TrendingUp, CalendarDays } from 'lucide-react'
import { useActivePath, navigateTab } from '@/lib/tab-nav'
import { haptic } from '@/lib/utils'
import { cn } from '@/lib/utils'

const tabs = [
  { href: '/home',     label: 'Hoard',    Icon: Coins        },
  { href: '/money',    label: 'Out',      Icon: TrendingDown },
  { href: '/in',       label: 'In',       Icon: TrendingUp   },
  { href: '/calendar', label: 'Calendar', Icon: CalendarDays },
]

const N    = tabs.length
const PAD  = 6   // inner padding of the capsule
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

/**
 * The pill glides as a soft blob: it stretches along the way (more for a
 * longer trip) and settles back round. Transform-only keyframes on the Web
 * Animations API, started on the tap itself — a CSS transition started in the
 * same frame as the screen switch got swallowed by the heavier screens'
 * render (Hoard → Calendar just snapped).
 */
let running: Animation | null = null
function glide(el: HTMLElement, from: number, to: number, quick: boolean) {
  const dist = Math.abs(to - from)
  if (!dist) return
  // Never stack animations: rapid taps reuse one at a time
  running?.cancel()
  running = quick
    // Tapping through fast: a plain short slide, no blob
    ? el.animate([
        { transform: `translateX(${from * 100}%)` },
        { transform: `translateX(${to * 100}%)` },
      ], { duration: 200, easing: EASE })
    : el.animate([
        { transform: `translateX(${from * 100}%) scale(1, 1)` },
        { transform: `translateX(${(from + to) * 50}%) scale(${1 + Math.min(0.5, 0.18 * dist)}, 0.9)`, offset: 0.45 },
        { transform: `translateX(${to * 100}%) scale(1, 1)` },
      ], { duration: 380 + 60 * Math.min(dist, 3), easing: EASE })
  const a = running
  a.onfinish = a.oncancel = () => { if (running === a) running = null }
}

let lastTapAt = -Infinity
let pendingNav = 0

/**
 * Floating frosted-glass tab bar (iOS-style capsule). Content scrolls
 * underneath and shows through the blur. A glass pill slides behind the
 * active tab. Height + bottom offset are mirrored by the layout's bottom
 * padding (`--tabbar-space`).
 */
export default function BottomNav() {
  // Optimistic: highlights (and the keep-alive screen) switch on tap, not on route commit
  const pathname  = useActivePath()
  const activeIdx = tabs.findIndex(t => pathname === t.href || pathname.startsWith(t.href + '/'))
  const pillRef   = useRef<HTMLDivElement>(null)
  const shownIdx  = useRef(activeIdx)   // where the pill is (or is gliding to)

  const moveTo = (idx: number, quick = false) => {
    const el = pillRef.current
    if (el && shownIdx.current >= 0 && idx >= 0 && idx !== shownIdx.current) glide(el, shownIdx.current, idx, quick)
    shownIdx.current = idx
  }
  // Switches that didn't start from a tap here (Profile, back, a link)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { moveTo(activeIdx) }, [activeIdx])

  return (
    <nav
      className="frost fixed z-50 left-1/2 flex items-stretch"
      style={{
        bottom:       'calc(env(safe-area-inset-bottom, 0px) + 10px)',
        width:        'min(calc(100% - 24px), 420px)',
        height:       62,
        padding:      PAD,
        borderRadius: 26,
        transform:    'translateX(-50%)',
        // Own layer in tab transitions: stays still while the screens slide
        viewTransitionName: 'tabbar',
      }}
    >
      {/* Sliding glass pill behind the active tab */}
      {activeIdx >= 0 && (
        <div
          ref={pillRef}
          aria-hidden
          className="absolute pointer-events-none"
          style={{
            top: PAD, bottom: PAD, left: PAD,
            width:        `calc((100% - ${PAD * 2}px) / ${N})`,
            borderRadius: 20,
            background:   'rgb(var(--rgb-ink) / 0.08)',
            boxShadow:    'inset 0 0.5px 0 var(--glass-hi), 0 0 0 0.5px rgb(var(--rgb-ink) / 0.05)',
            transform:    `translateX(${activeIdx * 100}%)`,
            willChange:   'transform',   // one small permanent layer: no promote/demote per tap
          }}
        />
      )}

      {tabs.map(({ href, label, Icon }, i) => {
        const active = pathname === href || pathname.startsWith(href + '/')
        return (
          <a
            key={href}
            href={href}
            // Switch the moment a finger lands: waiting for the lift (click)
            // added the whole tap's length before anything moved
            onPointerDown={e => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
              if (active && !pendingNav) return
              haptic('tap')
              const now = performance.now()
              const quick = now - lastTapAt < 450
              lastTapAt = now
              // Pill first, screen a frame later, so the glide is already
              // running on the compositor when the new screen renders. Taps
              // inside that window coalesce: only the last one switches screens.
              moveTo(i, quick)
              cancelAnimationFrame(pendingNav)
              pendingNav = requestAnimationFrame(() => {
                pendingNav = requestAnimationFrame(() => { pendingNav = 0; navigateTab(href) })
              })
            }}
            onClick={e => {
              // Modified clicks (open in new tab, desktop) keep the browser's behavior
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
              e.preventDefault()
            }}
            className={cn(
              'relative flex flex-col items-center justify-center gap-[3px] flex-1 min-w-0 select-none transition-colors duration-200',
              active ? 'text-gold' : 'text-ink-muted',
            )}
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <span style={{
              display:    'block',
              transform:  active ? 'scale(1.06)' : 'scale(1)',
              transition: 'transform 300ms cubic-bezier(0.34,1.56,0.64,1)',
            }}>
              <Icon size={21} strokeWidth={active ? 2.1 : 1.7} />
            </span>
            <span className={cn('text-[10px] leading-none tracking-[0.01em]', active ? 'font-semibold' : 'font-medium')}>
              {label}
            </span>
          </a>
        )
      })}
    </nav>
  )
}
