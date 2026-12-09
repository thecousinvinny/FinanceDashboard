'use client'

import { useLayoutEffect, useRef } from 'react'
import { afterSlide, onSlideDone, useScreenVisit } from '@/lib/tab-nav'

// ── Single drum column for one digit ─────────────────────────────────────────
//
// A short strip — 0-9 twice — that rolls once through to its digit with a CSS
// transform transition, so the compositor runs it off the main thread.
// History, both on iPhone: a strip of up to ~60 digits rolled through blank
// stretches (iOS only rasterizes part of a layer that tall), and a rAF drum
// rewriting text every frame stuttered whenever the main thread was busy (the
// tab slide, data landing). Twenty cells is small enough to stay painted.

const EASE    = 'cubic-bezier(0.22, 1, 0.36, 1)'   // easeOutQuint, no overshoot
const ROLL_MS = 650                                // later value changes
const CELLS   = Array.from({ length: 20 }, (_, i) => i % 10)

interface DrumProps {
  digit:          number  // 0-9, the target digit to land on
  placeFromRight: number  // 0 = ones, 1 = tens, 2 = hundreds, …
  totalDigits:    number  // total digit count in the formatted number
  spinAt:         number  // when this number's spin started (0 = not yet shown)
  exact?:         boolean // spinAt is a real start time, not a tab-slide estimate
  late?:          boolean // added by a value change after the spin ($96 → $101)
  dir:            1 | -1  // the whole number's last change went up / down
}

function Drum({ digit, placeFromRight, totalDigits, spinAt, exact, late, dir }: DrumProps) {
  const trackRef  = useRef<HTMLSpanElement>(null)
  const prevDigit = useRef(digit)
  const mounted   = useRef(false)
  const settle    = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useLayoutEffect(() => () => clearTimeout(settle.current), [])

  // At rest the digit is plain text (`staticRef`) and the strip is hidden; the
  // strip shows only while it rolls. A resting strip sat at N digit-heights
  // up, and at a fractional pixel ratio (a zoomed desktop browser: 110%,
  // 125%) N × 1em lands between device pixels differently for every N, so
  // neighbouring digits rested a pixel apart. Plain text shares one baseline.
  const staticRef = useRef<HTMLSpanElement>(null)
  const digitRef  = useRef(digit)
  digitRef.current = digit
  const cellRef   = useRef(10 + digit)
  const show = (rolling: boolean) => {
    const strip = trackRef.current, still = staticRef.current
    if (!strip || !still) return
    // Never 'visible': an explicit visible beats a hidden ancestor, so digits
    // on a hidden keep-alive screen (.screen-hidden) painted through onto the
    // visible one. Clearing the property inherits instead.
    strip.style.visibility = rolling ? '' : 'hidden'
    still.style.visibility = rolling ? 'hidden' : ''
  }
  useLayoutEffect(() => {
    const el = trackRef.current
    if (!el) return
    const landed = (e: TransitionEvent) => {
      if (e.target !== el || cellRef.current !== 10 + digitRef.current) return
      el.style.transition = 'none'
      el.style.transform  = `translateY(${-cellRef.current}em)`
      show(false)
    }
    el.addEventListener('transitionend', landed)
    return () => el.removeEventListener('transitionend', landed)
  }, [])

  // Higher places take a little longer, so the number settles right to left…
  const dur = 850 + placeFromRight * 90
  // …and start a beat later from the left
  const del = (totalDigits - 1 - placeFromRight) * 45

  // Resting on the second copy keeps a full 0-9 above every digit to roll through
  const at = (cell: number, transition = 'none') => {
    const el = trackRef.current
    if (!el) return
    cellRef.current = cell
    el.style.transition = transition
    el.style.transform  = transition === 'none' ? `translateY(${-cell}em)` : `translate3d(0, ${-cell}em, 0)`
    // Resting on this digit's own face: plain text; anywhere else the strip
    show(transition !== 'none' || cell !== 10 + digitRef.current)
  }
  const restart = () => { void trackRef.current?.offsetHeight }

  // The roll. Layout effect: a drum mounting after the roll is over shows its
  // digit on the first paint; one mounting mid-roll (a digit-count change)
  // joins it through a negative transition delay.
  useLayoutEffect(() => {
    const d = prevDigit.current
    const first = !mounted.current
    mounted.current = true
    if (!spinAt) { at(10 + d); return }
    const elapsed = performance.now() - spinAt
    if (elapsed >= del + dur) {
      // A new leading digit from a later change rolls up from 0 with the rest
      if (first && late) { at(10); restart(); at(10 + d, `transform ${ROLL_MS}ms ${EASE}`) }
      else at(10 + d)
      return
    }
    at(0)
    // Waiting out a tab slide: start on its real end, reading the digit then
    if (elapsed < 0 && !exact) return onSlideDone(() => {
      restart()
      at(10 + prevDigit.current, `transform ${dur}ms ${EASE} ${del}ms`)
    })
    restart()
    at(10 + d, `transform ${dur}ms ${EASE} ${del - elapsed}ms`)
  }, [spinAt, dur, del, exact])

  // A value change. Mid-roll: glide on to the new digit. Settled: a short
  // roll from the old digit to the new one, up when the number rose and down
  // when it fell (2,003 → 1,998 counts down), wrapping through 9 / 0.
  useLayoutEffect(() => {
    const from = prevDigit.current
    prevDigit.current = digit
    if (from === digit) return
    clearTimeout(settle.current)
    if (!spinAt) { at(10 + digit); return }
    // Still waiting for the slide: the roll will read the new digit when it starts
    if (performance.now() < spinAt) return
    const left = spinAt + del + dur - performance.now()
    if (left > 0) { at(10 + digit, `transform ${Math.max(250, left)}ms ${EASE}`); return }
    const roll = `transform ${ROLL_MS}ms ${EASE}`
    if (dir > 0) {
      // Up from a higher digit: start on the same face in the first copy
      if (digit < from) { at(from); restart() }
      at(10 + digit, roll)
    } else if (digit < from) {
      at(10 + digit, roll)
    } else {
      // Down to a higher digit: land on its face in the first copy, then
      // swap to the identical face in the second, where every digit rests
      at(digit, roll)
      settle.current = setTimeout(() => at(10 + digit), ROLL_MS + 30)
    }
  }, [digit, spinAt, dur, del])

  // No permanent will-change: it kept every digit strip (20em tall) on its own
  // GPU layer on all six kept-alive screens. The transition promotes it while
  // it runs.
  const cell: React.CSSProperties = { display: 'block', height: '1em', lineHeight: '1' }
  return (
    <span style={{ position: 'relative', display: 'inline-block', overflow: 'hidden', height: '1em', fontFamily: "var(--font-big-shoulders)", WebkitTextFillColor: 'currentColor' }}>
      {/* The strip stays in flow (it sets the drum's width: its widest digit)
          but is hidden at rest; server HTML shows the resting digit as text */}
      <span ref={trackRef} style={{ display: 'block', visibility: 'hidden', transform: `translateY(${-(10 + digit)}em)` }}>
        {CELLS.map((d, i) => <span key={i} style={cell}>{d}</span>)}
      </span>
      <span ref={staticRef} style={{ ...cell, position: 'absolute', top: 0, left: 0 }}>{digit}</span>
    </span>
  )
}

// ── Public component ──────────────────────────────────────────────────────────
interface Props {
  value:      number
  format:     (n: number) => string
  className?: string
  /** Outside a screen (the greeting): spin from this performance.now() time
   *  instead of on screen visits */
  startAt?:   number
}

export function SlotNumber({ value, format, className, startAt }: Props) {
  // One spin per screen visit, timed per number. Its digits share the start
  // time, so a value that settles in stages (a reload's lists arriving one by
  // one) lands mid-spin instead of restarting it, and a drum remounted by a
  // digit-count change joins in. A number that first appears later in the
  // visit (another pill, data arriving) gets its own spin. Not while the
  // screen is hidden (kept-alive), where nobody would see it.
  const visit = useScreenVisit()
  const spin  = useRef<{ visit: number; at: number } | null>(null)
  // After a tab slide, the roll waits for the screen to land (see afterSlide)
  if (visit > 0 && spin.current?.visit !== visit) spin.current = { visit, at: performance.now() + afterSlide() }
  const spinAt = startAt ?? (visit > 0 ? spin.current!.at : 0)
  // Which way the value last moved, so the digits roll the same way
  const last = useRef({ value, dir: 1 as 1 | -1 })
  if (value !== last.current.value) last.current = { value, dir: value > last.current.value ? 1 : -1 }
  // Drums mounting after this number's first paint come from a value change
  const painted = useRef(false)
  useLayoutEffect(() => { painted.current = true }, [])

  const str    = format(value)
  const tokens = str.split('').map(c => ({ char: c, isDigit: /\d/.test(c) }))
  const total  = tokens.filter(t => t.isDigit).length

  let di = 0
  return (
    <span className={className} style={{ display: 'inline-flex', alignItems: 'center' }}>
      {tokens.map((tok, i) => {
        if (!tok.isDigit) return <span key={i} style={{ lineHeight: 1 }}>{tok.char}</span>
        const digitIdx      = di++
        const placeFromRight = total - 1 - digitIdx
        // Keyed by place, so a digit-count change keeps the drums that exist
        // (they roll to their new digit) instead of remounting all of them
        return (
          <Drum
            key={`p${placeFromRight}`}
            digit={parseInt(tok.char)}
            placeFromRight={placeFromRight}
            totalDigits={total}
            spinAt={spinAt}
            exact={startAt !== undefined}
            late={painted.current}
            dir={last.current.dir}
          />
        )
      })}
    </span>
  )
}
