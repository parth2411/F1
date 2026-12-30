'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export interface Series { id: string | number; label: string; color: string; dashed?: boolean; values: (number | null)[] }

interface Props {
  label: string
  series: Series[]
  x: (number | string)[]
  height: number
  format: (v: number) => string
  tickFormat?: (v: number) => string
  xFormat?: (x: number | string) => string
  domain?: [number, number]
  ticks?: number[]
  invert?: boolean
  zero?: boolean
  endLabels?: boolean
  xAxis?: boolean
  /** When set, other series are drawn faint and left out of the tooltip. */
  focus?: Set<string | number>
  onPick?: (id: string | number) => void
  /** Controlled hover index, so several charts can share one crosshair. */
  hover?: number | null
  onHover?: (i: number | null) => void
}

function niceTicks(lo: number, hi: number, count = 5): number[] {
  const raw = (hi - lo) / count || 1
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const out = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Number(v.toFixed(10)))
  return out
}

export default function LineChart(p: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [own, setOwn] = useState<number | null>(null)
  useEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const hover = p.hover !== undefined ? p.hover : own
  const setHover = p.onHover ?? setOwn
  const m = { left: 46, right: p.endLabels ? 46 : 10, top: 10, bottom: p.xAxis === false ? 6 : 24 }
  const n = p.x.length
  const all = p.series.flatMap((s) => s.values.filter((v): v is number => v != null))
  const lo = p.domain?.[0] ?? Math.min(...all)
  const hi = p.domain?.[1] ?? Math.max(...all)
  const innerW = Math.max(1, width - m.left - m.right)
  const innerH = p.height - m.top - m.bottom
  const X = (i: number) => m.left + (n > 1 ? i / (n - 1) : 0.5) * innerW
  const Y = (v: number) => {
    const f = (v - lo) / (hi - lo || 1)
    return m.top + (p.invert ? f : 1 - f) * innerH
  }
  const ticks = p.ticks ?? niceTicks(lo, hi, Math.max(2, Math.round(innerH / 48)))
  const xStep = Math.max(1, Math.ceil(n / Math.max(2, innerW / 64)))
  const faint = (id: string | number) => !!p.focus?.size && !p.focus.has(id)

  const path = (values: (number | null)[]) => {
    let d = ''
    let pen = false
    values.forEach((v, i) => {
      if (v == null) { pen = false; return }
      d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`
      pen = true
    })
    return d
  }

  // Labels at line ends, pushed apart so they never overlap; a leader joins each to its line.
  const ends = p.endLabels
    ? p.series.map((s) => {
        let i = s.values.length - 1
        while (i >= 0 && s.values[i] == null) i--
        return i < s.values.length - 3 ? null : // a line that stops early is labelled where it stops
          { s, x: X(i), y: Y(s.values[i]!), ly: Y(s.values[i]!) }
      }).filter((e): e is NonNullable<typeof e> => !!e).sort((a, b) => a.y - b.y)
    : []
  ends.forEach((e, i) => { if (i) e.ly = Math.max(e.ly, ends[i - 1].ly + 13) })
  for (let i = ends.length - 1; i >= 0; i--) ends[i].ly = Math.min(ends[i].ly, i === ends.length - 1 ? p.height - m.bottom + 4 : ends[i + 1].ly - 13)

  const move = (clientX: number) => {
    const r = box.current!.getBoundingClientRect()
    setHover(Math.min(n - 1, Math.max(0, Math.round(((clientX - r.left - m.left) / innerW) * (n - 1)))))
  }
  const rows = hover == null ? [] : p.series
    .filter((s) => !faint(s.id) && s.values[hover] != null)
    .sort((a, b) => (p.invert ? 1 : -1) * (a.values[hover]! - b.values[hover]!))

  return (
    <div ref={box} className="relative" style={{ height: p.height }}>
      {width > 0 && all.length > 0 && (
        <svg
          width={width} height={p.height} role="img" aria-label={`${p.label}. Use the left and right arrow keys to read values.`} tabIndex={0}
          className="block touch-pan-y"
          onPointerMove={(e) => move(e.clientX)} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
            if (!step) return
            e.preventDefault()
            setHover(Math.min(n - 1, Math.max(0, (hover ?? (step > 0 ? -1 : n)) + step * Math.max(1, Math.round(n / 100)))))
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.left} x2={width - m.right} y1={Y(t)} y2={Y(t)} className="stroke-line" strokeWidth={1} />
              <text x={m.left - 8} y={Y(t) + 4} textAnchor="end" className="fill-ink-3 text-[11px]">{(p.tickFormat ?? p.format)(t)}</text>
            </g>
          ))}
          {p.zero && <line x1={m.left} x2={width - m.right} y1={Y(0)} y2={Y(0)} className="stroke-ink-2" strokeWidth={1.5} strokeDasharray="6 4" />}
          {p.xAxis !== false && p.x.map((v, i) => i % xStep === 0 && (
            <text key={i} x={X(i)} y={p.height - 6} textAnchor="middle" className="fill-ink-3 text-[11px]">{p.xFormat ? p.xFormat(v) : v}</text>
          ))}
          {[...p.series].sort((a, b) => Number(faint(b.id)) - Number(faint(a.id))).map((s) => (
            <path
              key={s.id} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
              strokeDasharray={s.dashed ? '6 5' : undefined} opacity={faint(s.id) ? 0.22 : 1} className="transition-opacity duration-200"
            />
          ))}
          {p.onPick && p.series.map((s) => (
            <path key={s.id} d={path(s.values)} fill="none" stroke="transparent" strokeWidth={12} className="cursor-pointer" onClick={() => p.onPick!(s.id)} />
          ))}
          {ends.map((e) => (
            <g key={e.s.id} opacity={faint(e.s.id) ? 0.5 : 1} className={cn(p.onPick && 'cursor-pointer')} onClick={() => p.onPick?.(e.s.id)}>
              <path d={`M${e.x + 3} ${e.y}L${width - m.right + 10} ${e.ly}`} stroke={e.s.color} strokeWidth={1} opacity={0.6} />
              <text x={width - m.right + 13} y={e.ly + 4} className="fill-ink-2 text-[11px] font-medium">{e.s.label}</text>
            </g>
          ))}
          {p.endLabels && p.series.map((s) => {
            let i = s.values.length - 1
            while (i >= 0 && s.values[i] == null) i--
            return i >= 0 && i < s.values.length - 3 && <text key={s.id} x={X(i) + 6} y={Y(s.values[i]!) + 4} opacity={faint(s.id) ? 0.5 : 1} className="fill-ink-2 text-[11px] font-medium">{s.label}</text>
          })}
          {hover != null && (
            <g pointerEvents="none">
              <line x1={X(hover)} x2={X(hover)} y1={m.top} y2={p.height - m.bottom} className="stroke-ink-3" />
              {rows.map((s) => <circle key={s.id} cx={X(hover)} cy={Y(s.values[hover]!)} r={4} fill={s.color} className="stroke-panel" strokeWidth={2} />)}
            </g>
          )}
        </svg>
      )}
      {hover != null && rows.length > 0 && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[7.5rem] rounded-md border border-line bg-ground px-2.5 py-2 text-xs"
          style={X(hover) > width / 2 ? { right: width - X(hover) + 12 } : { left: X(hover) + 12 }}
        >
          <div className="mb-1 text-ink-3">{p.xFormat ? p.xFormat(p.x[hover]) : p.x[hover]}</div>
          {rows.slice(0, 10).map((s) => (
            <div key={s.id} className="flex items-center gap-2 leading-5">
              <Key color={s.color} dashed={s.dashed} />
              <span className="font-semibold text-ink">{p.format(s.values[hover]!)}</span>
              <span className="ml-auto pl-2 text-ink-2">{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export const Key = ({ color, dashed }: { color: string; dashed?: boolean }) => (
  <svg width="16" height="4" aria-hidden="true" className="shrink-0"><line x1="1" x2="15" y1="2" y2="2" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray={dashed ? '3 5' : undefined} /></svg>
)
