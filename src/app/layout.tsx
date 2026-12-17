import type { Metadata } from 'next'
import Script from 'next/script'
import {
  Bricolage_Grotesque,
  Caveat,
  Instrument_Sans,
  Instrument_Serif,
  JetBrains_Mono,
} from 'next/font/google'
import { ThemeProvider } from '@/components/theme/ThemeProvider'
import { cn } from '@/lib/utils'
import './globals.css'

const bricolageHeading = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-heading',
})

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
})

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
})

const caveatScript = Caveat({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-script',
})

export const metadata: Metadata = {
  title: 'WhereToMeet — Different starting points. One place to meet.',
  description:
    'Share starting locations in a private room, compute a geographically fair midpoint, and pick a nearby venue everyone can reach.',
}

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem('wtm-theme');
    var isDark = stored === 'dark' || (stored !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  } catch (e) {}
})();
`

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        'h-full antialiased font-sans',
        instrumentSans.variable,
        bricolageHeading.variable,
        jetbrainsMono.variable,
        instrumentSerif.variable,
        caveatScript.variable
      )}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-accent selection:text-accent-foreground">
        <Script id="wtm-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
