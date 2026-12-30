'use client'

import { useState } from 'react'
import { ErrorNotice, Skeleton } from '@/components/common/Notice'
import Calendar from '@/components/season/Calendar'
import NextSession from '@/components/season/NextSession'
import ResultsMatrix from '@/components/season/ResultsMatrix'
import Standings from '@/components/season/Standings'
import TitleRace from '@/components/season/TitleRace'
import { useChampionship, useCurrent, useSeason } from '@/lib/api'

export default function SeasonPage() {
  const current = useCurrent()
  const [picked, setPicked] = useState<number>()
  const year = picked ?? current.data?.year
  const season = useSeason(year)
  const champ = useChampionship(year)

  if (current.error) return <ErrorNotice error={current.error} retry={() => current.refetch()} />
  const leader = champ.data?.drivers[0]
  const over = !!season.data?.length && season.data.every((m) => m.cancelled || Date.parse(m.end) < Date.now())

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1>{year ? `${year} season` : 'Season'}</h1>
          <p className="mt-1.5 min-h-5 text-sm text-ink-2">
            {champ.data && !champ.data.rounds.length && 'No races yet. Standings appear after the first round.'}
            {leader && champ.data!.rounds.length > 0 && (over
              ? `${leader.name} is champion with ${leader.points} points and ${leader.wins} wins.`
              : `${leader.name} leads with ${leader.points} points after ${champ.data!.rounds.length} rounds.`)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {current.data?.next && <NextSession next={current.data.next} />}
          <label className="flex items-center gap-2 text-sm text-ink-2">
            Season
            <select value={year ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>
              {(current.data?.years ?? []).map((y) => <option key={y}>{y}</option>)}
            </select>
          </label>
        </div>
      </div>

      {champ.error ? <ErrorNotice error={champ.error} retry={() => champ.refetch()} /> : !champ.data ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]"><Skeleton className="h-[30rem]" label="Loading standings" /><Skeleton className="h-[30rem]" /></div>
      ) : champ.data.rounds.length > 0 && (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <TitleRace key={year} data={champ.data} />
            <Standings data={champ.data} />
          </div>
          <ResultsMatrix data={champ.data} />
        </>
      )}

      {season.error ? <ErrorNotice error={season.error} retry={() => season.refetch()} />
        : !season.data ? <Skeleton className="h-96" label="Loading calendar" />
        : <Calendar year={year!} meetings={season.data} rounds={champ.data?.rounds ?? []} />}
    </div>
  )
}
