import type { Metadata } from 'next'
import { Archivo } from 'next/font/google'
import './globals.css'
import Header from '@/components/Header'
import Providers from './providers'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'] })

export const metadata: Metadata = {
  title: { default: 'F1 Dashboard', template: '%s | F1 Dashboard' },
  description: 'Replay any Formula 1 session on the real circuit, compare laps corner by corner, and follow the championship.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={archivo.className}>
        <Providers>
          <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50">Skip to content</a>
          <Header />
          <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 pt-6 sm:px-6">{children}</main>
        </Providers>
      </body>
    </html>
  )
}
