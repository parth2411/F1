'use client'

import Link from 'next/link'
import CircuitOutline from '@/components/common/CircuitOutline'
import { useOutlines, type Championship, type Meeting } from '@/lib/api'
import { cn } from '@/lib/utils'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function Calendar({ year, meetings, rounds }: { year: number; meetings: Meeting[]; rounds: Championship['rounds'] }) {
  const outlines = useOutlines(year)
  if (!meetings.length) return null
  return (
    <section>
      <h2>Calendar</h2>
      <p className="mb-4 mt-1 text-sm text-ink-2">Open any finished weekend to replay it.</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {meetings.map((m) => {
          const done = m.sessions.filter((s) => Date.parse(s.end) < Date.now())
          const open = done.find((s) => s.name === 'Race') ?? done[done.length - 1]
          const winner = rounds.find((r) => r.round === m.round && Math.abs(Date.parse(r.date) - Date.parse(m.end)) < 3 * 864e5)?.winner
          const body = (
            <>
              <CircuitOutline outline={outlines.data?.[m.circuit_key]} className={cn('h-24 w-full transition-colors duration-200', open ? 'text-ink-2 group-hover:text-ink' : 'text-ink-3 opacity-50')} />
              <span className="mt-3 block text-sm font-semibold leading-snug group-hover:underline group-hover:underline-offset-4">{m.name.replace('Grand Prix', 'GP')}</span>
              <span className="mt-0.5 block text-xs text-ink-3">{m.round ? `Round ${m.round}, ` : ''}{m.location}, {day(m.end)}</span>
              <span className="mt-0.5 block text-xs text-ink-2">{m.cancelled ? 'Cancelled' : winner ? `Won by ${winner}` : open ? '' : 'Upcoming'}</span>
            </>
          )
          return <li key={m.key}>{open ? <Link href={`/session/${open.key}`} className="group block rounded">{body}</Link> : <div>{body}</div>}</li>
        })}
      </ul>
    </section>
  )
}
