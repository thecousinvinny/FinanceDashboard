'use client'

import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { usePathname } from 'next/navigation'
import { dataVersion, onRemoteChange } from '@/lib/data-version'

/**
 * Keep-alive screens (see components/nav/ScreenKeepAlive.tsx).
 *
 * Each screen stays mounted after its first render; switching tabs only
 * toggles which one is visible. These helpers let a screen know whether it's
 * the visible one, and let navigation switch screens instantly instead of
 * waiting for the route transition to commit.
 */

// ── Optimistic active path ───────────────────────────────────────────────────
// Set on tap; cleared once the router's pathname catches up.
let pending: string | null = null
const listeners = new Set<() => void>()

export function setPendingPath(path: string) {
  if (pending === path) return
  pending = path
  listeners.forEach(l => l())
}
export function clearPendingPath() {
  if (pending === null) return
  pending = null
  listeners.forEach(l => l())
}
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } }

// Screen order, left to right: decides which way a tab change slides
const ORDER = ['/home', '/money', '/in', '/calendar', '/profile', '/settings']
const rank = (p: string) => ORDER.findIndex(o => p === o || p.startsWith(o + '/'))

type ViewTransition = { finished: Promise<void>; updateCallbackDone?: Promise<void>; skipTransition?: () => void }
type VTDocument = Document & { startViewTransition?: (cb: () => void) => ViewTransition }

// The slide in flight, and a counter so a superseded slide's update is a no-op
let currentVT: ViewTransition | null = null
let navSeq = 0
// Taps closer together than this switch without a slide
const RAPID_MS = 800
let lastNavAt = -Infinity

// iPhone / iPad: screens switch at most this often. Tapping through tabs
// flipped screens as fast as fingers could land, and each flip re-renders the
// screen coming in and the one going out; iOS froze after a run of them. A
// tap inside the gap waits out the rest of it (the last tap wins, navSeq).
const MIN_SWITCH_GAP_MS = 260
let lastSwitchAt = -Infinity
let deferredSwitch: ReturnType<typeof setTimeout> | undefined
// Gap before the switch that just ran — a quick one doesn't replay entrances
let lastSwitchGap = Infinity

/** True when the switch that just happened came hard on the heels of another:
 *  the screen shows settled instead of replaying its number rolls and bars. */
export function lastSwitchWasRapid(): boolean { return lastSwitchGap < RAPID_MS }

// The slide (globals.css: tab-in-* runs 420ms) plus a frame or two of capture
const SLIDE_MS = 480
let slideEndsAt = 0
// Resolves two frames after the running slide finishes; null when none runs
let slideDone: Promise<void> | null = null

/**
 * Entrance animations (number rolls, bars growing, the sparkline reveal) wait
 * for the tab slide. iOS Safari re-captures the incoming screen every frame of
 * a view transition, so anything animating inside it turns choppy — and the
 * frame where it hands back to the live page is a hitch of its own, so they
 * start two frames after the slide really ends, not at an estimate.
 * No wait on first load or after the greeting, where nothing slides.
 */
export function onSlideDone(cb: () => void): () => void {
  let live = true
  if (slideDone) slideDone.then(() => { if (live) cb() })
  else cb()
  return () => { live = false }
}

/** setTimeout that starts counting once the slide is done; returns a cancel. */
export function afterSlideTimeout(cb: () => void, ms: number): () => void {
  let t: ReturnType<typeof setTimeout> | undefined
  const cancel = onSlideDone(() => { t = setTimeout(cb, ms) })
  return () => { cancel(); clearTimeout(t) }
}

/**
 * iOS Safari can leave a scroll area nested in a position:fixed screen dead to
 * touch after a view transition (the calendar's lists: swipes did nothing).
 * Toggling overflow makes WebKit rebuild the scrolling layer. Scroll areas opt
 * in with `data-touch-scroll`; their position is kept.
 */
// Touch WebKit only (iPhone, iPad): on desktop it was a forced re-layout of
// the screen's scroll areas right as the slide landed, for nothing
const NEEDS_REVIVE = typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)))

function revive() {
  if (!NEEDS_REVIVE) return
  document.querySelectorAll<HTMLElement>('.screen-active [data-touch-scroll]').forEach(el => {
    const top = el.scrollTop, prev = el.style.overflowY
    el.style.overflowY = 'hidden'
    void el.offsetHeight
    el.style.overflowY = prev
    el.scrollTop = top
  })
}

/**
 * Back from the background: iOS can drop a suspended page's scrolling layers
 * (the same dead-to-touch scroll areas a slide can leave) and never settle a
 * slide that was running when it was suspended. Ends any such slide and
 * rebuilds the visible screen's scroll areas.
 */
export function repairAfterResume() {
  if (currentVT) {
    try { currentVT.skipTransition?.() } catch {}
    currentVT = null
  }
  delete document.documentElement.dataset.tabDir
  revive()
}

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
/** Two frames, or 150ms if frames are throttled (low-power mode, backgrounded). */
const twoFrames = () => new Promise<void>(r => {
  let fired = false
  const once = () => { if (!fired) { fired = true; r() } }
  requestAnimationFrame(() => requestAnimationFrame(once))
  setTimeout(once, 150)
})

/** Estimated ms until the slide ends (for CSS animation delays). */
export function afterSlide(ms = 0): number {
  return Math.max(ms, slideEndsAt - performance.now())
}

/**
 * Switch screens with a directional slide + fade. Uses the View Transitions
 * API: the browser snapshots the old and new screen and animates the
 * snapshots, so the screens' position:fixed FABs and sheets aren't disturbed
 * (a CSS transform on the screen wrapper would re-anchor them). The tab bar
 * and avatar have their own transition names and stay put (globals.css).
 * Without support (iOS < 18) or with reduced motion it's the plain switch.
 */
export function navigateTab(path: string, mode: 'replace' | 'push' = 'replace') {
  const from = pending ?? window.location.pathname
  // Back to where you are: also drops a switch still waiting on a slide
  if (from === path) { navSeq++; return }
  // Kept-alive screens need nothing from the server (their page.tsx renders
  // null), so the URL changes in place — Next 15 tracks the native history API.
  // A router navigation fetched the route from the server on every tap, and
  // after a deploy that fetch saw a new build and hard-reloaded the whole app.
  // Tabs replace (no back-swipe between them); Profile/Settings push.
  const seq = ++navSeq
  const go = () => {
    if (seq !== navSeq) return          // a later tap won; its own switch runs
    const t = performance.now()
    lastSwitchGap = t - lastSwitchAt
    lastSwitchAt = t
    setPendingPath(path)
    window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', path)
  }
  const doc = document as VTDocument
  // iPhone / iPad: no slide — the screen fades in (.screen-active). Every
  // slide snapshots the whole window with all six kept-alive screens behind
  // it, and even one tab at a time, guarded against rapid taps, iOS Safari
  // ran out of memory: the app froze, then reloaded. Desktop keeps the slide.
  if (NEEDS_REVIVE || !doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    clearTimeout(deferredSwitch)
    const gap = performance.now() - lastSwitchAt
    if (gap < MIN_SWITCH_GAP_MS) deferredSwitch = setTimeout(go, MIN_SWITCH_GAP_MS - gap)
    else go()
    return
  }
  // Rapid taps never start or interrupt a slide. Each slide snapshots the
  // whole screen: stacking them crashed iOS Safari, and skipping one mid-run
  // (what this did next) still broke it when tabs were tapped fast. A tap
  // during a slide switches the live page under it — the incoming snapshot
  // is live, so the new screen just shows up in the slide — once the slide's
  // own switch has run (before that, its capture would pick up ours). A tap
  // soon after one switches instantly.
  const now = performance.now()
  const rapid = now - lastNavAt < RAPID_MS
  lastNavAt = now
  if (currentVT) {
    const ready = currentVT.updateCallbackDone ?? Promise.resolve()
    ready.catch(() => {}).then(go)
    return
  }
  if (rapid) { go(); return }
  const root = document.documentElement
  // The snapshots do the animating; the screen's own fade-in would double it
  root.classList.add('vt')
  root.dataset.tabDir = rank(path) >= rank(from) ? 'fwd' : 'back'
  slideEndsAt = performance.now() + SLIDE_MS
  const vt = doc.startViewTransition(() => flushSync(go))
  currentVT = vt
  // Everything that waits for the slide (number rolls, bars, refreshes, the
  // old screen switching off) hangs off this, so it must always settle: iOS
  // Safari doesn't reliably settle `finished` for an interrupted slide, which
  // left every number stuck at 0. Capped at the slide's length plus margin.
  const finished = Promise.race([vt.finished.catch(() => {}), wait(SLIDE_MS + 400)])
  const done: Promise<void> = finished.then(twoFrames)
  slideDone = done
  done.then(revive)
  finished.then(() => {
    if (currentVT === vt) currentVT = null
    delete root.dataset.tabDir
    slideEndsAt = Math.min(slideEndsAt, performance.now())
  })
  done.then(() => { if (slideDone === done) slideDone = null })
}

/** The path being shown: the tapped destination if navigation is in flight, else the URL. */
export function useActivePath(): string {
  const pathname = usePathname()
  const p = useSyncExternalStore(subscribe, () => pending, () => null)
  return p ?? pathname
}

// ── Per-screen visibility ────────────────────────────────────────────────────
export const ScreenActiveContext = createContext(true)
/** Increments each time the screen is shown (starts at 1 when first shown). */
export const ScreenVisitContext = createContext(1)

// ── First screen ready (load screen) ─────────────────────────────────────────
// The load screen (BootSplash) stays up until the visible screen has its data.
// Sticky: a listener added after it fired runs at once.
let firstReady = false
const readyListeners = new Set<() => void>()
export function onScreenReady(cb: () => void): () => void {
  if (firstReady) { cb(); return () => {} }
  readyListeners.add(cb)
  return () => { readyListeners.delete(cb) }
}
/** Screens call this with "my data is loaded"; the visible one releases the load screen. */
export function useScreenReady(ready: boolean) {
  const active = useScreenActive()
  useEffect(() => {
    if (!ready || !active || firstReady) return
    firstReady = true
    readyListeners.forEach(l => l())
    readyListeners.clear()
  }, [ready, active])
}

// ── Replay ───────────────────────────────────────────────────────────────────
// Counts as a fresh visit to the visible screen, so its entrance animations
// play again — used when the greeting, which covered them, goes away.
const replayListeners = new Set<() => void>()
export function replayActiveScreen() { replayListeners.forEach(l => l()) }
export function onReplayActiveScreen(l: () => void) { replayListeners.add(l); return () => { replayListeners.delete(l) } }

/** True while this screen is the visible one (always true outside keep-alive). */
export function useScreenActive(): boolean {
  return useContext(ScreenActiveContext)
}

/**
 * Changes every time this screen is shown. Entrance animations (number drums,
 * chart draw-ins) key off it: screens now mount hidden in the background, so
 * a mount-time animation would play unseen — and never replay on return.
 * 0 while the screen hasn't been shown yet.
 */
export function useScreenVisit(): number {
  return useContext(ScreenVisitContext)
}

/**
 * Runs `cb` when this screen becomes visible again (not on first mount — the
 * screen's own mount effect handles that) **and** its data may be out of date:
 * something was added / paid / deleted since its last load (`data-version`),
 * or that load is over STALE_MS old. Data changes rarely, so most tab switches
 * refetch nothing.
 */
export function useOnScreenReturn(cb: () => void) {
  const active  = useScreenActive()
  const prev    = useRef(active)
  const cbRef   = useRef(cb)
  cbRef.current = cb
  // Mounting loads the screen's data, so that counts as the first refresh
  const last    = useRef<{ at: number; v: number } | null>(null)
  if (last.current === null) last.current = { at: performance.now(), v: dataVersion() }
  useEffect(() => {
    const returning = active && !prev.current
    prev.current = active
    if (!returning) return
    const l = last.current!
    if (l.v === dataVersion() && performance.now() - l.at < STALE_MS) return
    // After the slide and most of the entrance: the refresh's results (and the
    // comparison work on them) used to land mid number-roll and hitch it.
    // Nearly always nothing changed; when something did, it eases in.
    return afterSlideTimeout(() => {
      last.current = { at: performance.now(), v: dataVersion() }
      cbRef.current()
    }, REFRESH_DELAY_MS)
  }, [active])
  // Visible when something changes on another device: refresh in place
  useEffect(() => {
    if (!active) return
    return onRemoteChange(() => {
      last.current = { at: performance.now(), v: dataVersion() }
      cbRef.current()
    })
  }, [active])
}
const REFRESH_DELAY_MS = 900
const STALE_MS = 5 * 60_000
