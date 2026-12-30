import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import path from 'path'
import axios from 'axios'

const CACHE_DIR = process.env.F1_CACHE_DIR || path.join(process.cwd(), '.cache')
export const FOREVER = Number.MAX_SAFE_INTEGER
export const MINUTE = 60_000

export class UpstreamError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const inFlight = new Map<string, Promise<any>>()

/** Disk cache with request de-duplication. Serves a stale copy when the upstream fails. */
export async function cached<T>(key: string, ttl: number | ((value: T) => number), load: () => Promise<T>): Promise<T> {
  const pending = inFlight.get(key)
  if (pending) return pending

  const job = (async () => {
    const file = path.join(CACHE_DIR, createHash('sha1').update(key).digest('hex') + '.json')
    let stale: { expires: number; value: T } | null = null
    try {
      stale = JSON.parse(await fs.readFile(file, 'utf8'))
      if (stale && stale.expires > Date.now()) return stale.value
    } catch {
      // Missing or corrupt entry: reload it.
    }
    try {
      const value = await load()
      const life = typeof ttl === 'function' ? ttl(value) : ttl
      const expires = life === FOREVER ? FOREVER : Date.now() + life
      await fs.mkdir(CACHE_DIR, { recursive: true })
      const tmp = `${file}.${process.pid}.tmp`
      await fs.writeFile(tmp, JSON.stringify({ expires, value }))
      await fs.rename(tmp, file)
      return value
    } catch (err) {
      if (stale) return stale.value
      throw err
    }
  })()

  inFlight.set(key, job)
  try {
    return await job
  } finally {
    inFlight.delete(key)
  }
}

// Minimum gap between request starts, per host (OpenF1 allows 3/s, Jolpica 4/s).
const GAP: Record<string, number> = { 'api.openf1.org': 360, 'api.jolpi.ca': 280, 'api.multiviewer.app': 100 }
const OPENF1_PER_MINUTE = 28 // the free tier allows 30
const nextSlot = new Map<string, number>()
const openf1Starts: number[] = []

/** Reserves the next start time that respects both the per-second and per-minute limits. */
function reserve(host: string): number {
  let slot = Math.max(Date.now(), nextSlot.get(host) ?? 0)
  if (host === 'api.openf1.org') {
    if (openf1Starts.length >= OPENF1_PER_MINUTE) slot = Math.max(slot, openf1Starts.shift()! + MINUTE)
    openf1Starts.push(slot)
  }
  nextSlot.set(host, slot + (GAP[host] ?? 0))
  return slot
}

async function get(url: string): Promise<any> {
  const host = new URL(url).host
  for (let attempt = 0; ; attempt++) {
    await sleep(reserve(host) - Date.now())

    const res = await axios.get(url, { timeout: 45_000, validateStatus: () => true }).catch((e) => {
      throw new UpstreamError(502, `Could not reach ${host}: ${e.message}`)
    })
    if (res.status === 200) return res.data
    if (res.status === 404) return null
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await sleep((Number(res.headers['retry-after']) || 2 * 2 ** attempt) * 1000)
      continue
    }
    if (res.status === 401 || res.status === 403) {
      throw new UpstreamError(503, `${host} restricts free access while a session is running. Sessions you have already opened still work; try this one again about 30 minutes after the flag.`)
    }
    throw new UpstreamError(502, `${host} answered with status ${res.status}. Try again in a minute.`)
  }
}

/** OpenF1 rows; "no results" (404) becomes an empty list. */
export const openf1 = async (query: string): Promise<any[]> => (await get(`https://api.openf1.org/v1/${query}`)) ?? []
export const jolpica = async (p: string) => (await get(`https://api.jolpi.ca/ergast/f1/${p}`))?.MRData
export const circuitInfo = (key: number, year: number) => get(`https://api.multiviewer.app/api/v1/circuits/${key}/${year}`)
export const openMeteo = (query: string) => get(`https://api.open-meteo.com/v1/forecast?${query}`)
