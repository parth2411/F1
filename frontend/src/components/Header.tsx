'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'

const NAV = [{ href: '/', label: 'Season' }, { href: '/predictions', label: 'Predictions' }, { href: '/dashboard', label: 'Latest race' }]

export default function Header() {
  const { user, isLoading, logout } = useAuth()
  const path = usePathname()
  return (
    <header className="border-b border-line bg-panel">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-4 px-4 sm:gap-8 sm:px-6">
        <Link href="/" aria-label="F1 Dashboard" className="whitespace-nowrap text-base font-bold [font-stretch:120%]">F1<span className="max-sm:hidden"> Dashboard</span></Link>
        <nav aria-label="Main" className="flex h-full gap-4 sm:gap-6">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? 'page' : undefined}
              className={cn('flex items-center whitespace-nowrap border-b-2 border-transparent pt-0.5 text-sm text-ink-2 transition-colors hover:text-ink', path === n.href && 'border-ink text-ink')}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          {user ? (
            <>
              <span className="hidden text-ink-2 sm:inline">{user.first_name}</span>
              <button className="btn" onClick={logout}>Sign out</button>
            </>
          ) : !isLoading && <Link href="/auth/login" className="btn">Sign in</Link>}
        </div>
      </div>
    </header>
  )
}
