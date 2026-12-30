'use client'

import { useState } from 'react'
import LineChart from '@/components/common/LineChart'
import type { Championship } from '@/lib/api'
import { visible } from '@/lib/f1'

export default function TitleRace({ data }: { data: Championship }) {
  const [focus, setFocus] = useState<Set<string | number>>(new Set())
  const top = data.drivers.slice(0, 8)
  const series = top.map((d, i) => ({
    id: d.code, label: d.code, color: visible(d.color),
    dashed: top.slice(0, i).some((o) => o.team === d.team),
    values: d.rounds.map((r) => r.total),
  }))
  const pick = (id: string | number) => setFocus((f) => (f.has(id) ? new Set([...f].filter((x) => x !== id)) : new Set([...f, id])))
  return (
    <section className="panel">
      <h2>Title race</h2>
      <p className="mb-3 mt-1 text-sm text-ink-2">Points after each round, top eight drivers. Click a line to isolate it.</p>
      <LineChart
        label="Championship points by round" series={series} x={data.rounds.map((r) => r.round)} height={430}
        domain={[0, Math.max(...top.map((d) => d.points)) * 1.04]} format={(v) => String(v)}
        xFormat={(r) => `R${r}`} endLabels focus={focus} onPick={pick}
      />
    </section>
  )
}
