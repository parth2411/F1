'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as Tabs from '@radix-ui/react-tabs'
import { ErrorNotice, Skeleton } from '@/components/common/Notice'
import Assistant from '@/components/session/Assistant'
import DriverPicker from '@/components/session/DriverPicker'
import Messages from '@/components/session/Messages'
import Pace from '@/components/session/Pace'
import Replay from '@/components/session/Replay'
import Results from '@/components/session/Results'
import Strategy from '@/components/session/Strategy'
import Telemetry from '@/components/session/Telemetry'
import WinChances from '@/components/WinChances'
import { useSeason, useSession } from '@/lib/api'
import { classified } from '@/lib/f1'
import { cn } from '@/lib/utils'

const TABS = [['replay', 'Replay'], ['results', 'Results'], ['pace', 'Pace'], ['strategy', 'Tyres'], ['telemetry', 'Telemetry'], ['chances', 'Win chances'], ['messages', 'Race control'], ['assistant', 'Assistant']] as const

export default function SessionPage({ params }: { params: { key: string } }) {
  const session = useSession(params.key)
  const s = session.data
  const season = useSeason(s?.info.year)
  const router = useRouter()
  const [slow, setSlow] = useState(false)
  const [tab, setTab] = useState('replay')
  const [picked, setPicked] = useState<number[] | null>(null)

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab')
    if (TABS.some(([k]) => k === t)) setTab(t!)
  }, [])
  useEffect(() => {
    setSlow(false)
    const id = setTimeout(() => setSlow(true), 9000)
    return () => clearTimeout(id)
  }, [params.key])
  useEffect(() => { if (s) document.title = `${s.info.meeting} ${s.info.year}, ${s.info.name} | F1 Dashboard` }, [s])

  const changeTab = (t: string) => {
    setTab(t)
    window.history.replaceState(null, '', `?tab=${t}`)
  }

  if (session.error) return (
    <div className="space-y-4"><ErrorNotice error={session.error} retry={() => session.refetch()} /><Link href="/" className="btn">Back to the season</Link></div>
  )
  if (!s) return (
    <div className="space-y-5">
      <p className="text-sm text-ink-2" role="status">{slow
        ? 'Still loading. The free data source allows 30 requests a minute, so this can take up to a minute after opening several new sessions.'
        : 'Loading the session. The first visit takes a few seconds, then it is stored.'}</p>
      <Skeleton className="h-16" /><div className="grid gap-4 lg:grid-cols-[21rem_1fr]"><Skeleton className="h-[36rem]" /><Skeleton className="h-[36rem]" /></div>
    </div>
  )

  const order = classified(s)
  const selected = picked ?? order.slice(0, 3).map((d) => d.number)
  const toggle = (n: number) => setPicked(selected.includes(n) ? selected.filter((x) => x !== n) : [...selected, n])
  const past = season.data?.filter((m) => m.sessions.some((x) => Date.parse(x.end) < Date.now())) ?? []
  const meeting = past.find((m) => m.key === s.info.meeting_key)
  const view = { s, order, selected, toggle }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1>{s.info.meeting} {s.info.year}</h1>
          <p className="mt-1.5 text-sm text-ink-2">{s.info.circuit}, {s.info.country}, {new Date(s.info.start).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-2">
            Weekend
            <select value={s.info.meeting_key} onChange={(e) => {
              const m = past.find((x) => x.key === Number(e.target.value))!
              const done = m.sessions.filter((x) => Date.parse(x.end) < Date.now())
              router.push(`/session/${(done.find((x) => x.name === s.info.name) ?? done[done.length - 1]).key}?tab=${tab}`)
            }}>
              {!meeting && <option value={s.info.meeting_key}>{s.info.meeting}</option>}
              {past.map((m) => <option key={m.key} value={m.key}>{m.round ? `R${m.round} ` : ''}{m.name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            Session
            <select value={s.info.key} onChange={(e) => router.push(`/session/${e.target.value}?tab=${tab}`)}>
              {!meeting && <option value={s.info.key}>{s.info.name}</option>}
              {meeting?.sessions.filter((x) => Date.parse(x.end) < Date.now()).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <Tabs.Root value={tab} onValueChange={changeTab} className="mt-6">
        <Tabs.List aria-label="Session views" className="mb-5 flex gap-6 overflow-x-auto border-b border-line">
          {TABS.map(([k, label]) => (
            <Tabs.Trigger key={k} value={k} className={cn('-mb-px whitespace-nowrap border-b-2 border-transparent pb-2.5 pt-1 text-sm font-medium text-ink-2 transition-colors hover:text-ink data-[state=active]:border-ink data-[state=active]:text-ink')}>
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {(tab === 'pace' || tab === 'strategy') && <DriverPicker {...view} />}
        <Tabs.Content value="replay"><Replay key={s.info.key} {...view} /></Tabs.Content>
        <Tabs.Content value="results"><Results {...view} /></Tabs.Content>
        <Tabs.Content value="pace"><Pace {...view} /></Tabs.Content>
        <Tabs.Content value="strategy"><Strategy {...view} /></Tabs.Content>
        <Tabs.Content value="telemetry"><Telemetry key={s.info.key} {...view} /></Tabs.Content>
        <Tabs.Content value="chances"><WinChances year={s.info.year} meeting={s.info.meeting_key} /></Tabs.Content>
        <Tabs.Content value="messages"><Messages {...view} /></Tabs.Content>
        <Tabs.Content value="assistant"><Assistant key={s.info.key} sessionKey={s.info.key} ideas={s.info.is_race
          ? ['Who gained the most places, and how?', 'Which tyre strategy worked best?', 'Did the win chances get this race right?']
          : ['Who was quickest, and by how much?', 'Which teammates were furthest apart?', 'Who is most likely to win the race, and why?']} /></Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
