import { pushUiPrefs } from '@/lib/ui-prefs'

export type Theme = 'obsidian' | 'charcoal-slate' | 'slate-mist' | 'midnight-teal'

export interface ThemeDef {
  id:       Theme
  label:    string
  subtitle: string
  swatches: [string, string, string]  // [page, card, accent] — flat hex or gradient
}

export const THEMES: ThemeDef[] = [
  { id: 'obsidian',       label: 'Obsidian',   subtitle: 'Black',  swatches: ['#0A0A0B', '#16161B', '#D4AF37'] },
  { id: 'charcoal-slate', label: 'Graphite',   subtitle: 'Grey',   swatches: ['#161618', '#2C2C2F', '#E2BE5A'] },
  { id: 'midnight-teal',  label: 'Midnight',   subtitle: 'Navy',   swatches: ['#090C14', '#181E2C', '#8CC8FF'] },
  { id: 'slate-mist',     label: 'Slate Mist', subtitle: 'Light',  swatches: ['#EFF1F4', '#FFFFFF', '#A67C14'] },
]

const THEME_BG: Record<Theme, string> = {
  'obsidian':       '#0A0A0B',
  'charcoal-slate': '#161618',
  'slate-mist':     '#EFF1F4',
  'midnight-teal':  '#090C14',
}

export function applyTheme(t: Theme) {
  document.documentElement.classList.remove('charcoal-slate', 'slate-mist', 'light', 'midnight-teal')
  document.documentElement.style.colorScheme = ''

  if (t === 'charcoal-slate') {
    document.documentElement.classList.add('charcoal-slate')
  } else if (t === 'slate-mist') {
    document.documentElement.classList.add('slate-mist')
    document.documentElement.style.colorScheme = 'light'
  } else if (t === 'midnight-teal') {
    document.documentElement.classList.add('midnight-teal')
  }

  document.documentElement.style.background = THEME_BG[t]
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', THEME_BG[t])
  localStorage.setItem('theme', t)
  pushUiPrefs()
}

export function readTheme(): Theme {
  if (typeof window === 'undefined') return 'obsidian'
  const stored = localStorage.getItem('theme')
  if (stored === 'charcoal-slate') return 'charcoal-slate'
  if (stored === 'slate-mist')     return 'slate-mist'
  if (stored === 'midnight-teal')  return 'midnight-teal'
  return 'obsidian'
}
