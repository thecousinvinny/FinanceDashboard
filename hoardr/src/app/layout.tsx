import type { Metadata, Viewport } from 'next'
import { Montserrat, Big_Shoulders } from 'next/font/google'
import './globals.css'
import { GREETING_BOOT_SCRIPT } from '@/lib/greeting-boot'

const montserrat = Montserrat({
  subsets:  ['latin'],
  weight:   ['300', '400', '500', '600', '700'],
  variable: '--font-montserrat',
  display:  'swap',
})

const bigShoulders = Big_Shoulders({
  subsets:  ['latin'],
  weight:   ['700', '800'],
  variable: '--font-big-shoulders',
  display:  'swap',
  // next/font has no fallback-metric data for the unified "Big Shoulders"
  // family, which throws "Failed to find font override values" and crashes
  // the build worker. Disable the auto fallback adjustment to avoid it.
  adjustFontFallback: false,
})

export const metadata: Metadata = {
  title:       'Hoardr',
  description: 'Your personal finance hoard',
  appleWebApp: {
    capable:         true,
    statusBarStyle:  'black-translucent',
    title:           'Hoardr',
  },
}

export const viewport: Viewport = {
  width:             'device-width',
  initialScale:      1,
  maximumScale:      1,
  userScalable:      false,
  themeColor:        '#080810',
  viewportFit:       'cover',
  interactiveWidget: 'resizes-visual',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${montserrat.variable} ${bigShoulders.variable}`} style={{ backgroundColor: '#080810' }}>
      {/* Restore theme before first paint to prevent flash */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var t=localStorage.getItem('theme');if(t==='charcoal-slate'){document.documentElement.classList.add('charcoal-slate');document.documentElement.style.background='#161618'}else if(t==='slate-mist'){document.documentElement.classList.add('slate-mist');document.documentElement.style.background='#EFF1F4';document.documentElement.style.colorScheme='light'}else if(t==='midnight-teal'){document.documentElement.classList.add('midnight-teal');document.documentElement.style.background='#090C14'}else if(t==='mono-dark'){document.documentElement.classList.add('mono','mono-dark');document.documentElement.style.background='#000000'}else if(t==='mono-light'){document.documentElement.classList.add('slate-mist','mono','mono-light');document.documentElement.style.background='#FFFFFF';document.documentElement.style.colorScheme='light'}var bg=document.documentElement.style.background;if(bg){var sm=function(){var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',bg)};sm();document.addEventListener('DOMContentLoaded',sm)}})();(function(){var s=localStorage.getItem('sem-colors');if(!s)return;var th=localStorage.getItem('theme');if(th==='mono-dark'||th==='mono-light')return;try{var c=JSON.parse(s),el=document.documentElement;function r(h){var n=parseInt(h.replace('#',''),16);return((n>>16)&255)+','+((n>>8)&255)+','+(n&255)}if(c.income){if(c.income.type==='flat'){el.style.setProperty('--sem-income',c.income.hex);el.style.setProperty('--sem-income-rgb',r(c.income.hex));el.style.setProperty('--sem-income-from',c.income.hex);el.style.setProperty('--sem-income-to',c.income.hex);el.style.setProperty('--sem-income-angle','135deg')}else{el.style.setProperty('--sem-income',c.income.from);el.style.setProperty('--sem-income-rgb',r(c.income.from));el.style.setProperty('--sem-income-from',c.income.from);el.style.setProperty('--sem-income-to',c.income.to);el.style.setProperty('--sem-income-angle',c.income.angle+'deg');el.setAttribute('data-inc-grad','')}}if(c.expense){if(c.expense.type==='flat'){el.style.setProperty('--sem-expense',c.expense.hex);el.style.setProperty('--sem-expense-rgb',r(c.expense.hex));el.style.setProperty('--sem-expense-from',c.expense.hex);el.style.setProperty('--sem-expense-to',c.expense.hex);el.style.setProperty('--sem-expense-angle','135deg')}else{el.style.setProperty('--sem-expense',c.expense.from);el.style.setProperty('--sem-expense-rgb',r(c.expense.from));el.style.setProperty('--sem-expense-from',c.expense.from);el.style.setProperty('--sem-expense-to',c.expense.to);el.style.setProperty('--sem-expense-angle',c.expense.angle+'deg');el.setAttribute('data-exp-grad','')}}if(c.sub){if(c.sub.type==='flat'){el.style.setProperty('--sem-sub',c.sub.hex);el.style.setProperty('--sem-sub-from',c.sub.hex);el.style.setProperty('--sem-sub-to',c.sub.hex);el.style.setProperty('--sem-sub-angle','135deg')}else{el.style.setProperty('--sem-sub',c.sub.from);el.style.setProperty('--sem-sub-from',c.sub.from);el.style.setProperty('--sem-sub-to',c.sub.to);el.style.setProperty('--sem-sub-angle',c.sub.angle+'deg');el.setAttribute('data-sub-grad','')}}}catch(e){}})()`,
          }}
        />
        {/* Daily brief due? Cover the page before it paints (lib/greeting-boot.ts) */}
        <script dangerouslySetInnerHTML={{ __html: GREETING_BOOT_SCRIPT }} />
      </head>
      <body className="bg-bg-base text-ink font-sans antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}
