'use client'

import * as Tabs from '@radix-ui/react-tabs'
import type { Championship } from '@/lib/api'
import { visible } from '@/lib/f1'

const trigger = 'h-8 flex-1 rounded px-3 text-sm font-medium text-ink-2 transition-colors hover:text-ink data-[state=active]:bg-ink data-[state=active]:text-ground'

export default function Standings({ data }: { data: Championship }) {
  const rows = {
    drivers: data.drivers.map((d) => ({ id: d.code, name: d.name, sub: d.team, color: d.color, points: d.points, wins: d.wins })),
    constructors: data.constructors.map((c) => ({ id: c.name, name: c.name, sub: '', color: c.color, points: c.points, wins: c.wins })),
  }
  return (
    <Tabs.Root defaultValue="drivers" asChild>
      <section className="panel">
        <h2 className="mb-3">Standings</h2>
        <Tabs.List className="mb-3 flex gap-1 rounded-md bg-ground p-1">
          <Tabs.Trigger value="drivers" className={trigger}>Drivers</Tabs.Trigger>
          <Tabs.Trigger value="constructors" className={trigger}>Constructors</Tabs.Trigger>
        </Tabs.List>
        {(['drivers', 'constructors'] as const).map((k) => (
          <Tabs.Content key={k} value={k} tabIndex={-1} className="max-h-[25.5rem] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-panel"><tr><th className="w-8 pb-2">Pos</th><th className="pb-2">Name</th><th className="pb-2 pr-3 !text-right">Wins</th><th className="pb-2 pr-2 !text-right">Points</th></tr></thead>
              <tbody>
                {rows[k].map((r, i) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="py-1.5 text-ink-3">{i + 1}</td>
                    <td className="py-1.5">
                      <span className="flex items-center gap-2.5">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: visible(r.color) }} />
                        <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span>{r.sub && <span className="block text-xs text-ink-3">{r.sub}</span>}</span>
                      </span>
                    </td>
                    <td className="pr-3 text-right text-ink-2">{r.wins || ''}</td>
                    <td className="pr-2 text-right font-semibold">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Tabs.Content>
        ))}
      </section>
    </Tabs.Root>
  )
}
