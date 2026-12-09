import {
  Utensils, Coffee, Pizza, Wine, Apple, UtensilsCrossed,
  ShoppingBag, ShoppingCart, Package, Gift, Shirt, Tag,
  Car, Plane, Bike, Train, Bus, Fuel,
  Heart, Activity, Dumbbell, Pill, Stethoscope, Syringe,
  Music, Film, Tv, Headphones, Gamepad2, BookOpen,
  Home, Lightbulb, Hammer, Wrench, Bath, Sofa, Sparkles,
  DollarSign, CreditCard, Briefcase, PiggyBank, BarChart3, TrendingUp,
  Shield, ArrowLeftRight, RotateCcw, RefreshCw,
  Laptop, Smartphone, Wifi, Monitor, Camera, Code, Zap,
  Palette,
  LayoutGrid, type LucideIcon,
} from 'lucide-react'

// ── Icon registry ─────────────────────────────────────────────────────────────

export const ICON_REGISTRY: Record<string, LucideIcon> = {
  // Food & Drink
  Utensils, Coffee, Pizza, Wine, Apple, UtensilsCrossed,
  // Shopping
  ShoppingBag, ShoppingCart, Package, Gift, Shirt, Tag,
  // Transport & Travel
  Car, Plane, Bike, Train, Bus, Fuel,
  // Health & Wellness
  Heart, Activity, Dumbbell, Pill, Stethoscope, Syringe,
  // Entertainment
  Music, Film, Tv, Headphones, Gamepad2, BookOpen, Palette,
  // Home & Living
  Home, Lightbulb, Hammer, Wrench, Bath, Sofa, Sparkles,
  // Finance & Work
  DollarSign, CreditCard, Briefcase, PiggyBank, BarChart3, TrendingUp,
  Shield, ArrowLeftRight, RotateCcw, RefreshCw,
  // Tech
  Laptop, Smartphone, Wifi, Monitor, Camera, Code, Zap,
  // Fallback
  LayoutGrid,
}

export interface IconMeta {
  name:  string
  group: string
}

export const ICON_LIST: IconMeta[] = [
  // Food & Drink
  { name: 'Utensils',       group: 'Food & Drink' },
  { name: 'Coffee',         group: 'Food & Drink' },
  { name: 'Pizza',          group: 'Food & Drink' },
  { name: 'Wine',           group: 'Food & Drink' },
  { name: 'Apple',          group: 'Food & Drink' },
  { name: 'UtensilsCrossed',group: 'Food & Drink' },
  // Shopping
  { name: 'ShoppingBag',    group: 'Shopping' },
  { name: 'ShoppingCart',   group: 'Shopping' },
  { name: 'Package',        group: 'Shopping' },
  { name: 'Gift',           group: 'Shopping' },
  { name: 'Shirt',          group: 'Shopping' },
  { name: 'Tag',            group: 'Shopping' },
  // Transport
  { name: 'Car',            group: 'Transport' },
  { name: 'Plane',          group: 'Transport' },
  { name: 'Bike',           group: 'Transport' },
  { name: 'Train',          group: 'Transport' },
  { name: 'Bus',            group: 'Transport' },
  { name: 'Fuel',           group: 'Transport' },
  // Health
  { name: 'Heart',          group: 'Health' },
  { name: 'Activity',       group: 'Health' },
  { name: 'Dumbbell',       group: 'Health' },
  { name: 'Pill',           group: 'Health' },
  { name: 'Stethoscope',    group: 'Health' },
  { name: 'Syringe',        group: 'Health' },
  // Entertainment
  { name: 'Music',          group: 'Entertainment' },
  { name: 'Film',           group: 'Entertainment' },
  { name: 'Tv',             group: 'Entertainment' },
  { name: 'Headphones',     group: 'Entertainment' },
  { name: 'Gamepad2',       group: 'Entertainment' },
  { name: 'BookOpen',       group: 'Entertainment' },
  { name: 'Palette',        group: 'Entertainment' },
  // Home
  { name: 'Home',           group: 'Home' },
  { name: 'Lightbulb',      group: 'Home' },
  { name: 'Hammer',         group: 'Home' },
  { name: 'Wrench',         group: 'Home' },
  { name: 'Bath',           group: 'Home' },
  { name: 'Sofa',           group: 'Home' },
  { name: 'Sparkles',       group: 'Home' },
  // Finance
  { name: 'DollarSign',     group: 'Finance' },
  { name: 'CreditCard',     group: 'Finance' },
  { name: 'Briefcase',      group: 'Finance' },
  { name: 'PiggyBank',      group: 'Finance' },
  { name: 'BarChart3',      group: 'Finance' },
  { name: 'TrendingUp',     group: 'Finance' },
  { name: 'Shield',         group: 'Finance' },
  { name: 'ArrowLeftRight', group: 'Finance' },
  { name: 'RotateCcw',      group: 'Finance' },
  { name: 'RefreshCw',      group: 'Finance' },
  // Tech
  { name: 'Laptop',         group: 'Tech' },
  { name: 'Smartphone',     group: 'Tech' },
  { name: 'Wifi',           group: 'Tech' },
  { name: 'Monitor',        group: 'Tech' },
  { name: 'Camera',         group: 'Tech' },
  { name: 'Code',           group: 'Tech' },
  { name: 'Zap',            group: 'Tech' },
]

export const COLOR_PALETTE = [
  '#D4AF37', // gold
  '#22c55e', // emerald
  '#ef4444', // ruby
  '#8b5cf6', // violet
  '#f97316', // orange
  '#ec4899', // pink
  '#0ea5e9', // sky
  '#14b8a6', // teal
  '#3b82f6', // blue
  '#6366f1', // indigo
  '#f59e0b', // amber
  '#f43f5e', // rose
  '#84cc16', // lime
  '#06b6d4', // cyan
  '#64748b', // slate
  '#94a3b8', // muted
]

// ── Module-level cache ────────────────────────────────────────────────────────

export interface CategoryMeta {
  icon:    string
  color:   string
  tx_type: string
}

export const categoryMeta: Record<string, CategoryMeta> = {}

let metaLoaded = false

/** name → row id, so a write doesn't spend a round trip looking it up */
const categoryIds = new Map<string, string>()

type Db = { from: (t: string) => any }  // eslint-disable-line @typescript-eslint/no-explicit-any

/** The id of the account's category called `name`, creating it if it doesn't
 *  exist yet. Cached from syncCategories, so adding an expense is one write,
 *  not lookup → (create) → write. */
export async function categoryIdFor(supabase: Db, userId: string, name: string): Promise<string | null> {
  const hit = categoryIds.get(name)
  if (hit) return hit
  const { data: existing } = await supabase.from('categories').select('id').eq('user_id', userId).eq('name', name).maybeSingle()
  let id: string | null = existing?.id ?? null
  if (!id) {
    const { data: created } = await supabase.from('categories').insert({ user_id: userId, name }).select('id').single()
    id = created?.id ?? null
  }
  if (id) categoryIds.set(name, id)
  return id
}
export const CATEGORIES_CHANGED = 'categories-changed'

/** The account's categories (all of them — this replaces what was there). */
export function setCategoryMeta(cats: { name: string; icon: string; color: string; tx_type: string; id?: string }[]) {
  for (const k of Object.keys(categoryMeta)) delete categoryMeta[k]
  for (const c of cats) categoryMeta[c.name] = { icon: c.icon, color: c.color, tx_type: c.tx_type }
  // A deleted or renamed category must not keep a cached id
  for (const name of [...categoryIds.keys()]) if (!(name in categoryMeta)) categoryIds.delete(name)
  for (const c of cats) if (c.id) categoryIds.set(c.name, c.id)
  metaLoaded = true
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CATEGORIES_CHANGED))
}

/** Pulls the account's categories once per load (from AuthWatcher), so icons
 *  you changed and categories you added show everywhere, not only on the
 *  Categories page. */
export async function syncCategories() {
  const { createClient } = await import('@/lib/supabase/client')
  const supabase = createClient()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return
  const { data, error } = await supabase.from('categories')
    .select('id, name, icon, color, tx_type').eq('user_id', session.user.id)
  if (!error && data?.length) setCategoryMeta(data as { id: string; name: string; icon: string; color: string; tx_type: string }[])
}

/**
 * What a form offers for one type: the built-ins in their usual order (less
 * any you deleted), then categories you added. A name is stored once per
 * account, so a built-in shared by both types ('Stocks', 'Other') is kept by
 * the built-in lists rather than by its row's tx_type.
 */
export function categoriesFor<T extends { name: string }>(type: 'Expense' | 'Income', builtins: T[]): { name: string }[] {
  if (!metaLoaded) return builtins
  const builtinNames = new Set([...BUILTIN_EXPENSE_CATEGORIES, ...BUILTIN_INCOME_CATEGORIES].map(c => c.name))
  const custom = Object.entries(categoryMeta)
    .filter(([name, m]) => !builtinNames.has(name) && m.tx_type === type)
    .map(([name]) => ({ name }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return [...builtins.filter(b => b.name in categoryMeta), ...custom]
}

// ── Built-in defaults (used for seeding + fallback) ───────────────────────────

export const BUILTIN_EXPENSE_CATEGORIES: { name: string; icon: string; color: string }[] = [
  { name: 'Food',         icon: 'Utensils',       color: '#f97316' },
  { name: 'Fun',          icon: 'Gamepad2',       color: '#8b5cf6' },
  { name: 'Apparel',      icon: 'Shirt',          color: '#ec4899' },
  { name: 'Tech',         icon: 'Laptop',         color: '#0ea5e9' },
  { name: 'Home',         icon: 'Home',           color: '#14b8a6' },
  { name: 'Health',       icon: 'Heart',          color: '#ef4444' },
  { name: 'Travel',       icon: 'Plane',          color: '#6366f1' },
  { name: 'Tesla',        icon: 'Zap',            color: '#64748b' },
  { name: 'PC',           icon: 'Monitor',        color: '#3b82f6' },
  { name: 'Life',         icon: 'Sparkles',       color: '#D4AF37' },
  { name: 'Gift',         icon: 'Gift',           color: '#f43f5e' },
  { name: 'Insurance',    icon: 'Shield',         color: '#84cc16' },
  { name: 'Stocks',       icon: 'TrendingUp',     color: '#22c55e' },
  { name: 'Other',        icon: 'LayoutGrid',     color: '#94a3b8' },
]

export const BUILTIN_INCOME_CATEGORIES: { name: string; icon: string; color: string }[] = [
  { name: 'Repayment', icon: 'ArrowLeftRight', color: '#22c55e' },
  { name: 'Refund',    icon: 'RotateCcw',      color: '#06b6d4' },
  { name: 'Freelance', icon: 'Laptop',         color: '#D4AF37' },
  { name: 'Projects',  icon: 'Palette',        color: '#8b5cf6' },
  { name: 'Stocks',    icon: 'TrendingUp',     color: '#22c55e' },
  { name: 'Other',     icon: 'LayoutGrid',     color: '#94a3b8' },
]
