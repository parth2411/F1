import { useQuery } from '@tanstack/react-query'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001'

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API}/api${path}`, {
      method: init.method,
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    })
  } catch {
    throw new ApiError(0, `The backend is not reachable at ${API}. Start it, then try again.`)
  }
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new ApiError(res.status, json?.error ?? `The server answered with status ${res.status}.`)
  return json.data
}

export interface SessionRef { key: number; name: string; type: string; start: string; end: string }
export interface Meeting {
  key: number; round: number | null; name: string; location: string; country: string; circuit: string
  circuit_key: number; start: string; end: string; cancelled: boolean; sessions: SessionRef[]
}
export interface Current {
  year: number; years: number[]
  latest: (SessionRef & { meeting: string }) | null
  next: (SessionRef & { meeting: string; location: string; meeting_key: number; year: number }) | null
}
export interface StandingDriver {
  code: string; name: string; team: string; color: string; position: number; points: number; wins: number
  rounds: { result: string | null; points: number; total: number }[]
}
export interface Championship {
  rounds: { round: number; name: string; country: string; date: string; winner: string | null }[]
  drivers: StandingDriver[]
  constructors: { name: string; color: string; position: number; points: number; wins: number }[]
}
export interface Outline { x: number[]; y: number[]; rotation: number }
export interface Circuit extends Outline { corners: { label: string; x: number; y: number; angle: number }[] }

export interface Driver { number: number; code: string; name: string; team: string; color: string }
export interface Lap {
  driver: number; lap: number; t: number | null; time: number | null
  s1: number | null; s2: number | null; s3: number | null; trap: number | null; out: boolean; position: number | null
}
export interface Result {
  driver: number; position: number | null; laps: number; points: number | null; status: string | null
  gap: number | string | null | (number | null)[]; duration: number | null | (number | null)[]; grid: number | null
}
export interface Stint { driver: number; stint: number; from: number; to: number; compound: string; age: number }
export interface Control { t: number; lap: number | null; category: string; flag: string | null; scope: string | null; driver: number | null; message: string }
export interface SessionData {
  info: {
    key: number; name: string; type: string; year: number; start: string; end: string; meeting_key: number; meeting: string
    location: string; country: string; circuit: string; circuit_key: number; is_race: boolean; t0: number; duration: number
  }
  drivers: Driver[]; results: Result[]; laps: Lap[]; stints: Stint[]
  pits: { driver: number; lap: number; t: number; lane: number | null; stop: number | null }[]
  control: Control[]
  weather: { t: number; air: number; track: number; humidity: number; wind: number; rain: boolean }[]
  radio: { t: number; driver: number; url: string }[]
  positions: [t: number, driver: number, position: number][]
}
export type Interval = [t: number, driver: number, gap: number | string | null, interval: number | string | null]
export interface Frames { t: number[]; cars: Record<string, (number | null)[]> }
export interface Telemetry {
  t: number[]; d: number[]; speed: number[]; throttle: number[]; brake: number[]; gear: number[]; rpm: number[]
  x: (number | null)[]; y: (number | null)[]
}

export interface Prediction {
  meeting_key: number; meeting: string; year: number; start: string; stages: string[]; lineup_from: string | null; winner: string | null
  weather: { state: 'past' | 'too_early' | 'unavailable' } | { state: 'ready'; rain: number; temperature: number }
  drivers: { code: string; name: string; team: string; color: string; chances: (number | null)[]; form: number; carGap: number; practiceGap: number | null; grid: number | null }[]
}

const useF1 = <T,>(path: string, enabled = true) => useQuery<T, ApiError>({ queryKey: ['f1', path], queryFn: () => api<T>(`/f1${path}`), enabled })

export const useCurrent = () => useF1<Current>('/current')
export const useSeason = (year?: number) => useF1<Meeting[]>(`/season/${year}`, !!year)
export const useChampionship = (year?: number) => useF1<Championship>(`/championship/${year}`, !!year)
/** Refetched every five minutes, so an open tab follows the weekend and the forecast. */
export const usePrediction = (year?: number, meeting?: number) => useQuery<Prediction, ApiError>({
  queryKey: ['prediction', year, meeting], queryFn: () => api<Prediction>(`/f1/prediction/${year}/${meeting}`),
  enabled: !!year && !!meeting, refetchInterval: 5 * 60_000,
})
export const useOutlines = (year?: number) => useF1<Record<string, Outline>>(`/outlines/${year}`, !!year)
export const useCircuit = (key: number, year: number) => useF1<Circuit | null>(`/circuit/${key}/${year}`)
export const useSession = (key: string) => useF1<SessionData>(`/session/${key}`)
export const useIntervals = (key: number, enabled: boolean) => useF1<Interval[]>(`/session/${key}/intervals`, enabled)
export const useTelemetry = (key: number, driver?: number, lap?: number) => useF1<Telemetry>(`/session/${key}/telemetry/${driver}/${lap}`, !!driver && !!lap)
