import type { Championship } from '@/lib/api'

// One hue, light to dark: a better finish is brighter.
function shade(result: string | null) {
  const p = Number(result)
  if (result == null) return ''
  if (!p) return 'text-ink-3'
  if (p === 1) return 'bg-ink text-ground font-bold'
  if (p <= 3) return 'bg-[#8FC1CF] text-ground font-semibold'
  if (p <= 6) return 'bg-[#3F7382] text-ink'
  if (p <= 10) return 'bg-[#264B57] text-ink'
  return 'text-ink-2'
}
const NAMES: Record<string, string> = { R: 'Retired', D: 'Disqualified', W: 'Did not start', N: 'Not classified', E: 'Excluded', F: 'Did not qualify' }

export default function ResultsMatrix({ data }: { data: Championship }) {
  return (
    <section>
      <h2>Every finish</h2>
      <p className="mb-3 mt-1 text-sm text-ink-2">Race results by round. White is a win, pale blue a podium, darker blues the rest of the points.</p>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Race results by round">
        <table className="w-full border-separate border-spacing-0.5 text-center text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-ground pr-3">Driver</th>
              {data.rounds.map((r) => <th key={r.round} title={r.name} className="h-7 min-w-9 !text-center">R{r.round}</th>)}
              <th className="pl-3 !text-right">Points</th>
            </tr>
          </thead>
          <tbody>
            {data.drivers.map((d) => (
              <tr key={d.name}>
                <th scope="row" title={d.name} className="sticky left-0 z-10 bg-ground pr-3 !text-sm !font-semibold !text-ink">{d.code}</th>
                {d.rounds.map((r, i) => (
                  <td key={i} title={`${data.rounds[i].name}: ${r.result == null ? 'did not take part' : NAMES[r.result] ?? `P${r.result}`}, ${r.points} points`} className={`h-7 min-w-9 rounded ${shade(r.result)}`}>
                    {r.result}
                  </td>
                ))}
                <td className="pl-3 text-right text-sm font-semibold">{d.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-3">R retired, D disqualified, W did not start, N not classified. Points include sprints.</p>
    </section>
  )
}
