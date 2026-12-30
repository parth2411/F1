'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { Empty } from '@/components/common/Notice'
import { clock, visible } from '@/lib/f1'
import type { View } from './types'

const FLAG: Record<string, string> = { YELLOW: '#FFD12E', 'DOUBLE YELLOW': '#FFD12E', RED: '#FF6257', GREEN: '#45D98A', CLEAR: '#45D98A', BLUE: '#5AA9FF', CHEQUERED: '#EDF3F4', 'BLACK AND WHITE': '#EDF3F4' }

export default function Messages({ s }: View) {
  const [blue, setBlue] = useState(false)
  const [playing, setPlaying] = useState<string | null>(null)
  const [broken, setBroken] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => audio.current?.pause(), [])

  const play = (url: string) => {
    audio.current?.pause()
    if (playing === url) return setPlaying(null)
    const a = new Audio(url)
    audio.current = a
    a.onended = () => setPlaying(null)
    setPlaying(url)
    setBroken(null)
    a.play().catch(() => {
      if (audio.current !== a) return // replaced by another clip
      setPlaying(null)
      setBroken(url)
    })
  }
  const list = s.control.filter((c) => blue || c.flag !== 'BLUE')
  const drivers = new Map(s.drivers.map((d) => [d.number, d]))

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2>Race control</h2>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={blue} onChange={(e) => setBlue(e.target.checked)} className="h-4 w-4" />Show blue flags</label>
        </div>
        {list.length ? (
          <ul className="max-h-[42rem] overflow-y-auto text-sm">{list.map((c, i) => (
            <li key={i} className="grid grid-cols-[4rem_2.75rem_0.75rem_1fr] items-baseline gap-2 border-t border-line py-2">
              <span className="text-ink-3">{c.t < 0 ? 'Before' : clock(c.t)}</span><span className="text-ink-3">{c.lap ? `L${c.lap}` : ''}</span>
              {c.flag && FLAG[c.flag] ? <span className="h-2.5 w-2.5 self-center rounded-sm" style={{ background: FLAG[c.flag] }} /> : <span />}
              <span className="text-ink-2">{c.message}</span>
            </li>
          ))}</ul>
        ) : <Empty>Race control sent no messages in this session.</Empty>}
      </section>
      <section className="panel">
        <h2 className="mb-3">Team radio</h2>
        {s.radio.length ? (
          <ul className="max-h-[42rem] overflow-y-auto text-sm">{[...s.radio].sort((a, b) => a.t - b.t).map((r) => {
            const d = drivers.get(r.driver)
            const on = playing === r.url
            return (
              <li key={r.url} className="flex items-center gap-3 border-t border-line py-2 pr-2">
                <button className="btn h-8 w-8 !px-0" aria-label={`${on ? 'Stop' : 'Play'} ${d?.name ?? r.driver} at ${clock(r.t)}`} onClick={() => play(r.url)}>{on ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}</button>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: visible(d?.color ?? '') }} /><span className="font-semibold">{d?.code ?? r.driver}</span>
                <span className="ml-auto text-ink-3">{broken === r.url ? 'Clip unavailable' : r.t < 0 ? 'Before start' : clock(r.t)}</span>
              </li>
            )
          })}</ul>
        ) : <Empty>No radio clips were published for this session.</Empty>}
      </section>
    </div>
  )
}
