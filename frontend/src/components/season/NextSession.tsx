'use client'

import { useEffect, useState } from 'react'
import type { Current } from '@/lib/api'

export default function NextSession({ next }: { next: NonNullable<Current['next']> }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(id)
  }, [])
  const mins = Math.max(0, Math.floor((Date.parse(next.start) - now) / 60_000))
  const left = mins >= 1440 ? `in ${Math.floor(mins / 1440)} days` : mins >= 60 ? `in ${Math.floor(mins / 60)} h ${mins % 60} min` : mins ? `in ${mins} min` : 'running now'
  return (
    <p className="text-sm text-ink-2">
      Next: <span className="font-medium text-ink">{next.meeting}, {next.name}</span> {left}
      <span className="text-ink-3">, {new Date(next.start).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
    </p>
  )
}
