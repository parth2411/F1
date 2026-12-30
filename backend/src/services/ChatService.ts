import { Pool } from 'pg'
import axios from 'axios'
import { getCurrent, getSession } from './F1Service'
import { describePrediction } from './prediction'

type Message = { role: 'user' | 'assistant'; content: string }

export class ChatService {
  private db = new Pool({ connectionString: process.env.DATABASE_URL })
  private aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8002'

  /** The open session, that weekend's win chances, and the next race's win chances. */
  private async buildContext(sessionKey: number | null): Promise<string> {
    const [session, current] = await Promise.all([sessionKey ? getSession(sessionKey) : null, getCurrent().catch(() => null)])
    const next = current?.next
    const weekends = [session && { year: session.info.year, key: session.info.meeting_key }, next && { year: next.year, key: next.meeting_key }]
      .filter((w, i, a) => !!w && a.findIndex((o) => o?.key === w.key) === i)
    // A missing prediction must not stop the assistant from answering.
    const predictions = await Promise.all(weekends.map((w) => describePrediction(w!.year, w!.key).catch(() => '')))
    return [session ? describeSession(session) : '', ...predictions].filter(Boolean).join('\n\n').slice(0, 20_000)
  }

  async ask(userId: number, message: string, sessionKey: number | null, history: Message[]): Promise<string> {
    const context = await this.buildContext(sessionKey)
    const { data } = await axios.post(`${this.aiServiceUrl}/chat/f1-expert`, { message, context, history }, { timeout: 45_000 })
    await this.db
      .query('INSERT INTO chat_history (user_id, message, response, context_data) VALUES ($1, $2, $3, $4)', [userId, message, data.response, { session_key: sessionKey }])
      .catch((err) => console.error('Could not save chat history:', err.message))
    return data.response
  }
}

/** Plain-text summary of the real session, small enough for a prompt. */
export function describeSession(s: any): string {
  const code = new Map<number, string>(s.drivers.map((d: any) => [d.number, d.code]))
  const lines = [`${s.info.year} ${s.info.meeting}, ${s.info.name}, ${s.info.location}, ${s.info.start}`, '', 'Classification (grid, laps, gap, best lap, stints, stops):']
  const byPosition = [...s.results].sort((a: any, b: any) => (a.position ?? 99) - (b.position ?? 99))
  for (const r of byPosition) {
    const d = s.drivers.find((x: any) => x.number === r.driver)
    const best = s.laps.filter((l: any) => l.driver === r.driver && l.time).sort((a: any, b: any) => a.time - b.time)[0]
    const stints = s.stints.filter((x: any) => x.driver === r.driver).map((x: any) => `${x.compound} L${x.from}-${x.to}`).join(', ')
    const stops = s.pits.filter((p: any) => p.driver === r.driver && p.stop).map((p: any) => `L${p.lap} ${p.stop}s`).join(', ')
    lines.push(`${r.status ?? `P${r.position}`} ${d?.name} (${code.get(r.driver)}, ${d?.team}); grid ${r.grid ?? '?'}; ${r.laps} laps; gap ${JSON.stringify(r.gap)}; best ${best ? `${best.time} on L${best.lap}` : 'none'}; ${stints || 'no stint data'}; stops: ${stops || 'none'}`)
  }
  const w = s.weather[Math.floor(s.weather.length / 2)]
  if (w) lines.push('', `Weather mid-session: air ${w.air}C, track ${w.track}C, rain at any point: ${s.weather.some((x: any) => x.rain)}`)
  lines.push('', 'Race control (key messages):')
  const key = s.control.filter((c: any) => /SAFETY CAR|RED FLAG|PENALTY|CHEQUERED|RETIRED|STOPPED/i.test(c.message)).slice(0, 40)
  key.forEach((c: any) => lines.push(`L${c.lap ?? '-'} ${c.message}`))
  return lines.join('\n').slice(0, 15_000)
}
