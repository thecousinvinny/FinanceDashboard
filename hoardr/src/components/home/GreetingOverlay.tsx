'use client'

import { hiResGoogle } from '@/lib/image'
import { loadNowWeather, getWeatherInfo, type NowWeather } from '@/lib/weather'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { $fk, localToday, nextRenewalDate, type BillingSpec } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { calFetch } from '@/lib/calendar'
import type { BillingCycle } from '@/types'
import type { Session } from '@supabase/supabase-js'
import { GREET_BOOT_CLASS } from '@/lib/greeting-boot'
import { replayActiveScreen } from '@/lib/tab-nav'
import { SplashMark } from '@/components/nav/BootSplash'
import { SlotNumber } from '@/components/ui/SlotNumber'
import { HomeHero } from '@/components/home/HomeHero'
import type { HeroSeries } from '@/components/home/PaceChart'
import { buildHeroSeries, heroHistoryStart } from '@/lib/hero-series'
import { beginHeroHandoff, endHeroHandoff } from '@/lib/hero-handoff'

/**
 * Daily brief shown when the app opens. Doubles as the warm-up screen: while
 * it's up, ScreenKeepAlive mounts and loads every tab behind it, so the app is
 * instant once it's dismissed.
 */

const LS_AVATAR = 'hoardr-avatar-url'
const LS_NAME   = 'hoardr-greeting-name'
const SHOW_EVENT = 'hoardr-show-greeting'

/** Open the brief now, skipping the once-per-launch rule (Settings → Preview). */
export function showGreeting() {
  window.dispatchEvent(new Event(SHOW_EVENT))
}

const M = 'var(--font-montserrat)'

/** Google avatar URLs carry a size suffix (=s96-c); ask for a banner-sized one. */
// The banner is up to 380px wide at 2-3x on retina screens
const hiRes = (url: string) => hiResGoogle(url, 1200)

/** Resolves once the image is decoded (or failed, or 1.5s passed); never rejects. */
function preloadImage(src: string): Promise<void> {
  return new Promise(resolve => {
    const img = new Image()
    const done = () => resolve()
    const t = setTimeout(done, 1500)
    img.onload = () => { clearTimeout(t); (img.decode ? img.decode() : Promise.resolve()).then(done, done) }
    img.onerror = () => { clearTimeout(t); done() }
    img.src = src
  })
}

function timeGreeting(): string {
  const h = new Date().getHours()
  if (h >= 5  && h < 12) return 'Good morning'
  if (h >= 12 && h < 17) return 'Good afternoon'
  if (h >= 17 && h < 21) return 'Good evening'
  return 'Good night'
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
function addDays(ds: string, n: number) { const [y, m, d] = ds.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)) }
function dayLabel(ds: string, today: string) {
  if (ds === today) return 'Today'
  if (ds === addDays(today, 1)) return 'Tomorrow'
  const [y, m, d] = ds.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' })
}
function fmtTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}${m ? `:${pad(m)}` : ''}${h >= 12 ? 'pm' : 'am'}`
}
function advancePay(ds: string, freq: string) {
  const [y, m, d] = ds.split('-').map(Number)
  const dt = freq === 'Weekly' ? new Date(y, m - 1, d + 7) : freq === 'Biweekly' ? new Date(y, m - 1, d + 14)
           : freq === 'Semimonthly' ? new Date(y, m - 1, d + 15) : new Date(y, m, d)
  return ymd(dt)
}

interface UpItem { date: string; title: string; amount: number; kind: 'bill' | 'pay' }
interface TodayEv { title: string; time: string | null }
interface Brief {
  income: number; noSpendDays: number; enRoute: number
  /** Now + today's high/low; null without a known location */
  weather: NowWeather | null
  upcoming: UpItem[]; today: TodayEv[] | null
  /** Hoard's hero, the same card that flies onto Home when this closes */
  hero: { spent: number; month: HeroSeries; year: HeroSeries }
}

const FLY_MS = 560
/** The hero rides a little smaller on the card (more photo); it grows to full size landing on Home */
const HERO_SCALE = 0.84
const HERO_H = 292

export function GreetingOverlay() {
  const [show,     setShow]     = useState(false)
  const [ready,    setReady]    = useState(false)   // card may enter
  const [exiting,  setExiting]  = useState(false)
  const [name,     setName]     = useState('')
  const [avatar,   setAvatar]   = useState<string | null>(null)
  const [brief,    setBrief]    = useState<Brief | null>(null)
  const [greeting, setGreeting] = useState('')
  const [todayStr, setTodayStr] = useState('')
  const genRef = useRef(0)
  // 0 = the automatic showing at launch; each manual preview bumps it
  const [runKey, setRunKey] = useState(0)
  const authSubRef = useRef<{ unsubscribe: () => void } | null>(null)
  // When the card entered: every number's roll is timed from it
  const enterAt = useRef(0)
  const heroRef = useRef<HTMLDivElement>(null)

  // Layout effect: the scrim is up before the first paint after hydration, so
  // the page never flashes underneath before the brief appears.
  useLayoutEffect(() => {
    // At launch the <head> script has already decided (lib/greeting-boot.ts)
    if (runKey === 0 && !document.documentElement.classList.contains(GREET_BOOT_CLASS)) return
    setReady(false); setExiting(false); setBrief(null)
    enterAt.current = 0
    const today = localToday()
    setTodayStr(today)
    setGreeting(timeGreeting())
    const cachedName = localStorage.getItem(LS_NAME)
    if (cachedName) setName(cachedName)
    const cachedAvatar = localStorage.getItem(LS_AVATAR)
    // Start fetching the banner image right away; it's the slowest asset
    if (cachedAvatar) { setAvatar(cachedAvatar); preloadImage(hiRes(cachedAvatar)) }

    setShow(true)
    // Everything (numbers, today's events, the banner image) lands in one
    // reveal. The slow extras are capped one by one (photo 1.5s, weather 2s,
    // calendar 2.5s) so the data nearly always wins; this cap is only for a
    // very slow connection. Revealing before the data made the card change
    // shape when it arrived.
    const readyTimer = setTimeout(() => setReady(true), 5000)
    const gen = ++genRef.current

    async function loadData() {
      const supabase = createClient()

      // Wait for the session — check now, then listen briefly for it
      let resolved = false
      const session = await new Promise<Session | null>((resolve) => {
        const done = (sess: Session | null) => { if (!resolved) { resolved = true; resolve(sess) } }
        supabase.auth.getSession().then(({ data }) => { if (data.session) done(data.session) })
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, sess) => {
          if (sess) { authSubRef.current = null; subscription.unsubscribe(); done(sess) }
        })
        authSubRef.current = subscription
        setTimeout(() => { authSubRef.current = null; subscription.unsubscribe(); done(null) }, 5000)
      })
      if (gen !== genRef.current) return
      if (!session) { setReady(true); return }

      const [ty, tm, td] = today.split('-').map(Number)
      const weekEnd = addDays(today, 7)

      // Profile first-class: today's calendar hangs off its calendar ids, so it
      // starts as soon as the profile is back instead of after everything else.
      const profileP = supabase.from('profiles').select('display_name, avatar_url, calendar_prefs').eq('id', session.user.id).single()
      const todayP = profileP.then(async ({ data: profile }): Promise<TodayEv[]> => {
        const calIds = ((profile?.calendar_prefs as { googleCalendarIds?: string[] } | null)?.googleCalendarIds) ?? []
        if (calIds.length === 0) return []
        const tMin = new Date(ty, tm - 1, td).toISOString()
        const tMax = new Date(ty, tm - 1, td, 23, 59, 59).toISOString()
        const lists = await Promise.all(calIds.map(id =>
          calFetch(`/api/calendar?action=events&calendarId=${encodeURIComponent(id)}&timeMin=${encodeURIComponent(tMin)}&timeMax=${encodeURIComponent(tMax)}`)
            .then(r => r.ok ? r.json() : { items: [] })
            .then((d: { items?: Array<{ summary?: string; start: { date?: string; dateTime?: string } }> }) => d.items ?? [])
            .catch(() => [])
        ))
        return lists.flat().map(e => ({
          title: e.summary ?? '(no title)',
          time:  e.start.dateTime ? e.start.dateTime.slice(11, 16) : null,
        })).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
      })
      // The banner image can preload while the numbers are still in flight
      const avatarP = profileP.then(({ data: profile }) => {
        const url = (profile?.avatar_url as string | null)
          ?? (session.user.user_metadata?.avatar_url as string | null)
          ?? (session.user.user_metadata?.picture as string | null) ?? null
        return url ? preloadImage(hiRes(url)).then(() => url) : null
      })

      const [
        { data: expData }, { data: incData }, { data: subs }, { data: streams },
        { data: wish }, { data: profile }, todayEvs, avatarUrl, weather,
      ] = await Promise.all([
        supabase.from('expenses').select('cost, date, name').gte('date', heroHistoryStart(today)).lte('date', today),
        supabase.from('income').select('amount, date').gte('date', heroHistoryStart(today)).lte('date', today),
        supabase.from('subscriptions').select('name, cost, billing, billing_every, billing_unit, next_renewal, monthly_cost').eq('status', 'Active'),
        supabase.from('revenue_streams').select('name, amount, freq, next_pay_date'),
        supabase.from('wishlist').select('id').eq('status', 'Ordered'),
        profileP,
        // A slow calendar shows as an empty day rather than holding the card
        Promise.race([todayP, new Promise<TodayEv[]>(r => setTimeout(() => r([]), 2500))]),
        avatarP,
        // At most ~2s, and only with a location already allowed (never prompts)
        Promise.race([loadNowWeather(), new Promise<null>(r => setTimeout(() => r(null), 2000))]),
      ])
      if (gen !== genRef.current) return

      // The hero's numbers come from the same builder Home uses
      const subNames = new Set((subs ?? []).map(x => String(x.name).toLowerCase()))
      const hero = buildHeroSeries(
        (expData ?? []) as { cost: number; date: string; name: string | null }[],
        (incData ?? []) as { amount: number; date: string }[],
        subNames, today,
      )
      const spent  = hero.month.cum[hero.month.cum.length - 1] ?? 0
      const income = hero.month.inc.reduce((a, v) => a + v, 0)
      // Full days only: today isn't over yet
      const noSpendDays = hero.month.out.slice(0, td - 1).filter(v => v === 0).length

      const upcoming: UpItem[] = []
      for (const s of subs ?? []) {
        if (!s.next_renewal || !s.billing) continue
        let d = String(s.next_renewal)
        while (d < today) d = nextRenewalDate(d, s as BillingSpec)
        if (d <= weekEnd) upcoming.push({ date: d, title: String(s.name), amount: Number(s.cost), kind: 'bill' })
      }
      for (const r of streams ?? []) {
        if (!r.next_pay_date || !r.freq) continue
        let d = String(r.next_pay_date)
        while (d < today) d = advancePay(d, String(r.freq))
        if (d <= weekEnd) upcoming.push({ date: d, title: String(r.name), amount: Number(r.amount), kind: 'pay' })
      }
      upcoming.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'pay' ? -1 : 1))

      const fullName = (profile?.display_name as string | null) ?? (session.user.user_metadata?.full_name as string | null) ?? ''
      const firstName = fullName.split(' ')[0]
      if (firstName) { setName(firstName); localStorage.setItem(LS_NAME, firstName) }
      if (avatarUrl) { setAvatar(avatarUrl); localStorage.setItem(LS_AVATAR, avatarUrl) }

      setBrief({
        income, noSpendDays, upcoming, today: todayEvs, weather,
        enRoute: (wish ?? []).length,
        hero: { spent, month: hero.month, year: hero.year },
      })
      setReady(true)
    }

    loadData().catch(() => { if (gen === genRef.current) setReady(true) })
    return () => {
      genRef.current++; clearTimeout(readyTimer)
      authSubRef.current?.unsubscribe(); authSubRef.current = null
    }
  }, [runKey])

  useEffect(() => {
    const onShow = () => setRunKey(k => k + 1)
    window.addEventListener(SHOW_EVENT, onShow)
    return () => window.removeEventListener(SHOW_EVENT, onShow)
  }, [])

  // Our backdrop is up: drop the boot cover that hid the page until now
  useLayoutEffect(() => {
    if (show) document.documentElement.classList.remove(GREET_BOOT_CLASS)
  }, [show])

  /** Flies a frozen copy of the card's hero onto Home's, which stays hidden
   *  (and skips its entrance) until the copy lands on it. */
  function flyHeroHome() {
    const src = heroRef.current?.firstElementChild?.firstElementChild as HTMLElement | null
    const dst = document.querySelector<HTMLElement>('[data-home-hero]')
    if (!src || !dst || dst.closest('.screen-hidden')) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // a: where it shows (scaled), w × h: its real size, b: where it lands
    const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect()
    const w = src.offsetWidth, h = src.offsetHeight
    if (!a.width || !w || b.bottom <= 0 || b.top >= window.innerHeight) return
    const ghost = src.cloneNode(true) as HTMLElement
    // Frozen: a clone would replay every entrance animation from the start
    ghost.querySelectorAll<HTMLElement | SVGElement>('*').forEach(n => { n.style.animation = 'none' })
    Object.assign(ghost.style, {
      position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${w}px`, height: `${h}px`,
      margin: '0', zIndex: '90', pointerEvents: 'none', transformOrigin: '0 0', willChange: 'transform',
      transform: `scale(${a.width / w})`,
      boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
    })
    document.body.appendChild(ghost)
    beginHeroHandoff()
    void ghost.offsetHeight
    const ease = `${FLY_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`
    const move = `translate3d(${b.left - a.left}px, ${b.top - a.top}px, 0)`
    // Phone: Home's hero is the same shape, so one uniform scale lands it
    // exactly (transform only). Desktop: Home's card is much wider than the
    // greeting's but just as tall — a uniform scale doubled its height, then
    // the copy vanished onto the shorter card. There it resizes to Home's box
    // instead (the chart stretches; the text keeps its size).
    const sameShape = Math.abs(b.width / w - b.height / h) < 0.03
    if (sameShape) {
      ghost.style.transition = `transform ${ease}, box-shadow ${FLY_MS}ms ease`
      ghost.style.transform = `${move} scale(${b.width / w})`
    } else {
      ghost.style.transition = `transform ${ease}, width ${ease}, height ${ease}, box-shadow ${FLY_MS}ms ease`
      ghost.style.transform = `${move} scale(1)`
      ghost.style.width  = `${b.width}px`
      ghost.style.height = `${b.height}px`
    }
    ghost.style.boxShadow = '0 0 0 rgba(0,0,0,0)'
    setTimeout(() => {
      endHeroHandoff()
      // Home's hero paints under it first, then the copy goes
      requestAnimationFrame(() => requestAnimationFrame(() => ghost.remove()))
    }, FLY_MS + 20)
  }

  function dismiss() {
    flyHeroHome()
    // The screen's entrance animations ran unseen behind the backdrop; replay
    // them as it fades away
    replayActiveScreen()
    setExiting(true)
    setTimeout(() => setShow(false), 340)
  }

  if (!show) return null
  if (ready && !enterAt.current) enterAt.current = performance.now()
  const rollAt = (ms: number) => enterAt.current + ms

  const dateLine = todayStr
    ? new Date(todayStr + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    : ''
  // Two of each: the hero takes the room the photo had
  const upShown = brief?.upcoming.slice(0, 2) ?? []
  const upMore  = (brief?.upcoming.length ?? 0) - upShown.length
  const billsDue = brief?.upcoming.filter(u => u.kind === 'bill').reduce((s, u) => s + u.amount, 0) ?? 0
  const payDue   = brief?.upcoming.filter(u => u.kind === 'pay').reduce((s, u) => s + u.amount, 0) ?? 0
  const evShown = brief?.today?.slice(0, 2) ?? []
  const evMore  = (brief?.today?.length ?? 0) - evShown.length

  const muted = 'rgb(var(--rgb-ink-muted))'
  const ink   = 'rgb(var(--rgb-ink))'
  const hair  = 'rgb(var(--rgb-ink) / 0.07)'
  const label: React.CSSProperties = { fontSize: 10.5, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', color: muted, fontFamily: M }
  const head: React.CSSProperties = { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 10 }
  const section = (d: number): React.CSSProperties => ({ padding: '13px 0', borderTop: `1px solid ${hair}`, ['--d' as string]: `${d}ms` })
  // Display face, like the rolling digits inside it
  const statNum: React.CSSProperties = { display: 'flex', fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-big-shoulders)', letterSpacing: '0.01em', lineHeight: 1.1, color: ink, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  const statLbl: React.CSSProperties = { fontSize: 11, color: muted, marginBottom: 2 }
  const cell = (i: number): React.CSSProperties => ({ flex: 1, minWidth: 0, paddingLeft: i ? 12 : 0, borderLeft: i ? `1px solid ${hair}` : 'none' })

  return (
    <div
      onClick={ready ? dismiss : undefined}
      style={{
        position: 'fixed', inset: 0, zIndex: 80,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: 'env(safe-area-inset-top, 44px) 16px env(safe-area-inset-bottom, 34px)',
        boxSizing: 'border-box',
        // No backdrop blur: re-blurring the page while every tab mounts behind
        // it is what made the entrance stutter.
        // Opaque: nothing of the app (still mounting and animating) shows through
        background: 'radial-gradient(110% 70% at 50% 30%, rgb(var(--rgb-bg-surface) / 0.7), transparent 70%), var(--color-bg-base)',
        opacity: exiting ? 0 : 1,
        transition: 'opacity 340ms ease',
        userSelect: 'none', WebkitUserSelect: 'none',
      }}
    >
      {/* Loading: the same icon + bars as the load screen (BootSplash), at the
          same spot — the head script shows that one under this from the first
          frame, so the icon is there throughout */}
      {!ready && (
        <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, pointerEvents: 'none' }}>
          <SplashMark />
        </div>
      )}

      {/* Same card on phone and desktop: max 380px, narrower only on small screens */}
      {ready && <div className={exiting ? 'greet-card-out' : 'greet-card-in'} style={{
        position: 'relative',
        // Fills the screen (less the "tap to continue" line): the photo takes
        // whatever the stats leave, so nothing scrolls on phone or desktop
        width: '100%', maxWidth: 380,
        height: 'min(calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 76px), 900px)',
        borderRadius: 28, overflow: 'hidden',
        background: 'var(--color-bg-surface)',
        boxShadow: '0 40px 100px rgba(0,0,0,0.5), 0 0 0 0.5px rgb(var(--rgb-ink) / 0.10)',
        display: 'flex', flexDirection: 'column',
      }}>
        {/* One scroller: the photo scrolls away with the card on short screens */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflowY: 'auto', overscrollBehavior: 'contain' }}>
        {/* Hero: the profile photo takes the top of the card, greeting where it fades out */}
        <div style={{ position: 'relative', flex: '1 0 96px', overflow: 'hidden', background: '#0c0c0f' }}>
          {avatar ? (
            <img
              src={hiRes(avatar)} alt="" draggable={false}
              className="greet-banner-img"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 25%' }}
            />
          ) : (
            <div className="greet-banner-img" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(150deg, #E9CD7A 0%, #B08A2A 55%, #3a2c08 100%)' }} />
          )}
          {/* Dark wash for legibility, fading into the card */}
          <div style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(180deg, rgba(6,6,9,0) 38%, rgba(6,6,9,0.45) 65%, rgba(6,6,9,0.85) 86%, var(--color-bg-surface) 100%)',
          }} />
          <div style={{ position: 'absolute', left: 22, right: 22, bottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)', fontFamily: M, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{dateLine}</p>
              {brief?.weather && (() => {
                const { Icon, desc } = getWeatherInfo(brief.weather.code)
                return (
                  <p aria-label={`${desc}, ${brief.weather.temp} degrees, high ${brief.weather.high}, low ${brief.weather.low}`}
                    style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0, fontFamily: M, color: '#fff', textShadow: '0 1px 8px rgba(0,0,0,0.45)' }}>
                    <Icon size={15} strokeWidth={1.9} />
                    <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em' }}>{brief.weather.temp}°</span>
                    <span style={{ fontSize: 11, fontWeight: 500, color: 'rgba(255,255,255,0.6)' }}>H {brief.weather.high}° L {brief.weather.low}°</span>
                  </p>
                )
              })()}
            </div>
            <h1 style={{ marginTop: 4, fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', color: '#fff', lineHeight: 1.15, fontFamily: M, textShadow: '0 2px 14px rgba(0,0,0,0.4)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {greeting}{name ? `, ${name}` : ''}
            </h1>
          </div>
        </div>

        <div style={{ flexShrink: 0, padding: '2px 22px 4px', fontFamily: M }}>
          {/* Hoard's hero, exactly as on Home. It flies there when the card closes.
              Full card width, so on a phone it matches Home's width too. */}
          <section className="greet-rise" style={{ padding: '6px 0 14px', ['--d' as string]: '120ms' }}>
            <div
              ref={heroRef} style={{ margin: '0 -22px' }}
              // The month/year dots switch the view here instead of closing the card
              onClick={e => { if ((e.target as HTMLElement).closest('button')) e.stopPropagation() }}
            >
              {/* Scaled, not resized: it must be the exact card Home shows, just smaller */}
              {/* Its height is held even before the numbers land, so the photo
                  never takes the room and then shrinks when the hero arrives */}
              <div style={{ height: HERO_H, transform: `scale(${HERO_SCALE})`, transformOrigin: 'top center', marginBottom: -(1 - HERO_SCALE) * HERO_H }}>
                {brief && (
                  <HomeHero
                    spent={brief.hero.spent} month={brief.hero.month} year={brief.hero.year}
                    greeting={{ rollAt, chartDelay: 380 }}
                  />
                )}
              </div>
            </div>
          </section>

          {/* The rest of the numbers, right under the hero */}
          <section className="greet-rise" style={{ ...section(200), display: 'flex' }}>
            <div style={cell(0)}>
              <p style={statLbl}>Income</p>
              <p style={{ ...statNum, color: 'var(--sem-income)' }}>{brief ? <SlotNumber value={brief.income} format={n => `+${$fk(n)}`} startAt={rollAt(820)} /> : '—'}</p>
            </div>
            <div style={cell(1)}>
              <p style={statLbl}>No-spend days</p>
              <p style={statNum}>{brief ? <SlotNumber value={brief.noSpendDays} format={n => String(Math.round(n))} startAt={rollAt(880)} /> : '—'}</p>
            </div>
            <div style={cell(2)}>
              <p style={statLbl}>On the way</p>
              <p style={statNum}>{brief ? `${brief.enRoute} ${brief.enRoute === 1 ? 'order' : 'orders'}` : '—'}</p>
            </div>
          </section>

          {/* Today */}
          <section className="greet-rise" style={section(280)}>
            <div style={head}>
              <span style={label}>Today</span>
              {!!brief?.today?.length && <span style={{ fontSize: 11.5, color: muted }}>{brief.today.length} {brief.today.length === 1 ? 'event' : 'events'}</span>}
            </div>
            {brief?.today == null || evShown.length === 0 ? (
              <p style={{ fontSize: 14, color: muted }}>Nothing on the calendar</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {evShown.map((e, i) => (
                  <div key={i} className="greet-rise" style={{ display: 'flex', alignItems: 'baseline', gap: 12, ['--d' as string]: `${380 + i * 70}ms` }}>
                    <span style={{ width: 52, flexShrink: 0, fontSize: 12.5, color: muted, fontVariantNumeric: 'tabular-nums' }}>{e.time ? fmtTime(e.time) : 'All day'}</span>
                    <span style={{ fontSize: 14.5, color: ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.title}</span>
                  </div>
                ))}
                {evMore > 0 && <p style={{ fontSize: 12.5, color: muted, paddingLeft: 64 }}>+{evMore} more</p>}
              </div>
            )}
          </section>

          {/* Next 7 days */}
          <section className="greet-rise" style={section(360)}>
            <div style={head}>
              <span style={label}>Next 7 days</span>
              {brief && (billsDue > 0 || payDue > 0) && (
                <span style={{ fontSize: 11.5, color: muted, whiteSpace: 'nowrap' }}>
                  {billsDue > 0 && <>{$fk(billsDue)} out</>}
                  {billsDue > 0 && payDue > 0 && ' · '}
                  {payDue > 0 && <span style={{ color: 'var(--sem-income)' }}>+{$fk(payDue)} in</span>}
                </span>
              )}
            </div>
            {upShown.length === 0 ? (
              <p style={{ fontSize: 14, color: muted }}>No bills or paydays coming up</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {upShown.map((u, i) => (
                  <div key={i} className="greet-rise" style={{ display: 'flex', alignItems: 'center', gap: 10, ['--d' as string]: `${460 + i * 70}ms` }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', flexShrink: 0, background: u.kind === 'pay' ? 'var(--sem-income)' : 'var(--accent)' }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, color: ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.title}</span>
                    <span style={{ fontSize: 12.5, color: muted }}>{dayLabel(u.date, todayStr)}</span>
                    <span style={{ width: 62, textAlign: 'right', fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: u.kind === 'pay' ? 'var(--sem-income)' : ink }}>
                      {u.kind === 'pay' ? '+' : ''}{$fk(u.amount)}
                    </span>
                  </div>
                ))}
                {upMore > 0 && <p style={{ fontSize: 12.5, color: muted, paddingLeft: 16 }}>+{upMore} more</p>}
              </div>
            )}
          </section>

        </div>
        </div>
      </div>}

      {ready && (
        <p className="greet-fade" style={{ marginTop: 14, fontSize: 12, color: 'rgb(var(--rgb-ink-muted))', fontFamily: M, letterSpacing: '0.02em', ['--d' as string]: '650ms' }}>
          Tap anywhere to continue
        </p>
      )}
    </div>
  )
}
