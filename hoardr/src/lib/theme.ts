import { pushUiPrefs } from '@/lib/ui-prefs'
import { applySemanticColors } from '@/lib/semantic-colors'

export type Theme = 'obsidian' | 'charcoal-slate' | 'slate-mist' | 'midnight-teal' | 'mono-dark' | 'mono-light'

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
  { id: 'mono-dark',      label: 'Noir',       subtitle: 'Mono dark',  swatches: ['#000000', '#161616', '#FFFFFF'] },
  { id: 'mono-light',     label: 'Blanc',      subtitle: 'Mono light', swatches: ['#FFFFFF', '#F0F0F0', '#0A0A0A'] },
]

const THEME_BG: Record<Theme, string> = {
  'obsidian':       '#0A0A0B',
  'charcoal-slate': '#161618',
  'slate-mist':     '#EFF1F4',
  'midnight-teal':  '#090C14',
  'mono-dark':      '#000000',
  'mono-light':     '#FFFFFF',
}

export function applyTheme(t: Theme) {
  document.documentElement.classList.remove('charcoal-slate', 'slate-mist', 'light', 'midnight-teal', 'mono', 'mono-dark', 'mono-light')
  document.documentElement.style.colorScheme = ''

  if (t === 'charcoal-slate') {
    document.documentElement.classList.add('charcoal-slate')
  } else if (t === 'slate-mist') {
    document.documentElement.classList.add('slate-mist')
    document.documentElement.style.colorScheme = 'light'
  } else if (t === 'midnight-teal') {
    document.documentElement.classList.add('midnight-teal')
  } else if (t === 'mono-dark') {
    document.documentElement.classList.add('mono', 'mono-dark')
  } else if (t === 'mono-light') {
    // slate-mist brings every light-mode fix; mono-light recolors it
    document.documentElement.classList.add('slate-mist', 'mono', 'mono-light')
    document.documentElement.style.colorScheme = 'light'
  }

  // Mono themes set aside your accent colors; any other theme brings them back
  applySemanticColors()
  window.dispatchEvent(new CustomEvent('sem-colors-changed'))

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
  if (stored === 'mono-dark')      return 'mono-dark'
  if (stored === 'mono-light')     return 'mono-light'
  return 'obsidian'
}
